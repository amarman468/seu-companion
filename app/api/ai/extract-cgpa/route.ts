import { NextRequest, NextResponse } from "next/server";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { parseDataUriImage, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { getGradePoint, normalizeTranscriptGrade } from "@/lib/constants";
import {
  assertAiRouteAllowed,
  extractGeminiCandidateText,
  resolveLiveAiModels,
} from "@/lib/gemini-helpers";
import { z } from "zod";
import { readJsonBody } from "@/lib/read-json-body";

export const maxDuration = 60;

const extractedCourseSchema = z.object({
  courseName: z.preprocess(
    (v) => (typeof v === "number" ? String(v) : v),
    z.string().trim().min(1).max(100)
  ),
  credits: z.coerce.number().min(0).max(12),
  grade: z.preprocess(
    (v) => (v == null ? "F" : String(v)),
    z.string().trim().min(1).max(5)
  ),
  gradePoint: z.preprocess(
    (v) => (v == null || v === "" ? undefined : v),
    z.coerce.number().min(0).max(4.0).optional()
  ),
});

const extractedSemesterSchema = z.object({
  name: z.preprocess(
    (v) => (v == null || v === "" ? undefined : String(v)),
    z.string().trim().min(1).max(60).optional()
  ),
  courses: z.array(z.unknown()).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const aiBlocked = await assertAiRouteAllowed(guard.user.role, "/dashboard/cgpa");
    if (aiBlocked) {
      return NextResponse.json({ error: aiBlocked.error }, { status: aiBlocked.status });
    }

    const rateLimitResult = await checkPersistentRateLimit(`extract-cgpa:${guard.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const dailyLimitResult = await checkPersistentRateLimit(`ai-extract-cgpa-daily:${guard.user.id}`, {
      maxRequests: 60,
      windowSeconds: 86_400,
    });

    if (!dailyLimitResult.success) {
      return NextResponse.json(
        {
          error: `Daily CGPA OCR limit reached. Try again in ${Math.ceil(dailyLimitResult.resetInSeconds / 60)} minutes.`,
        },
        { status: 429 }
      );
    }

    if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "AI OCR service is not configured on the server." },
        { status: 503 }
      );
    }

    const body = await readJsonBody(req, 4_300_000);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.status === 413 ? "Request body too large" : "Invalid JSON body" },
        { status: body.status }
      );
    }
    const imageBase64 =
      body.value && typeof body.value === "object"
        ? (body.value as { imageBase64?: unknown }).imageBase64
        : undefined;

    if (typeof imageBase64 !== "string" || !imageBase64) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    const parsedImage = parseDataUriImage(imageBase64, MAX_VALIDATION_PHOTO_BYTES);
    if (!parsedImage) {
      return NextResponse.json(
        { error: "Invalid image. Please upload a JPEG, PNG, WebP, or GIF screenshot under 3MB." },
        { status: 400 }
      );
    }

    const safeDataUri = `data:${parsedImage.contentType};base64,${parsedImage.buffer.toString("base64")}`;

    const promptText = `You are an OCR and data extraction expert. I am providing you with a screenshot of a Southeast University (Bangladesh) student's academic portal (UMS) showing their grades.

Your task is to extract the semester names and the corresponding courses, credits, and grades.

Return ONLY a valid JSON array of objects representing each semester. Do NOT wrap the JSON in Markdown formatting (no \`\`\`json). The format must exactly match this interface:

[
  {
    "name": "Semester Name (e.g. Fall 2023)",
    "courses": [
      {
        "courseName": "Course Code or Name (e.g. CSE 101)",
        "credits": 3,
        "grade": "A",
        "gradePoint": 3.75
      }
    ]
  }
]

Use Southeast University's official UGC grading scale (A+=4.00, A=3.75, A-=3.50, B+=3.25, B=3.00, B-=2.75, C+=2.50, C=2.25, D=2.00, F=0.00; use W/I for withdrawn/incomplete). Return ONLY raw JSON.`;

    let extractedText = "";
    const { geminiModel: liveGeminiModel, openAiModel: liveOpenAiModel } =
      await resolveLiveAiModels();

    if (process.env.GEMINI_API_KEY) {
      try {
        const geminiModel = encodeURIComponent(liveGeminiModel);

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
          {
            method: "POST",
            signal: AbortSignal.timeout(18_000),
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": process.env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: promptText },
                    {
                      inlineData: {
                        mimeType: parsedImage.contentType,
                        data: parsedImage.buffer.toString("base64"),
                      },
                    },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.1,
              },
            }),
          }
        );

        if (response.ok) {
          const data = await response.json();
          extractedText = extractGeminiCandidateText(data);
        } else {
          const errorData = await response.json().catch(() => ({}));
          console.error("Gemini API error:", errorData);
        }
      } catch (geminiErr) {
        console.error("Gemini OCR request failed, falling back if configured:", geminiErr);
      }
    }

    if (!extractedText && process.env.OPENAI_API_KEY) {
      try {
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          signal: AbortSignal.timeout(18_000),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: liveOpenAiModel,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: promptText },
                  {
                    type: "image_url",
                    image_url: { url: safeDataUri },
                  },
                ],
              },
            ],
            temperature: 0.1,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          extractedText = data.choices?.[0]?.message?.content?.trim() || "";
        } else {
          const errorData = await response.json().catch(() => ({}));
          console.error("OpenAI API error:", errorData);
        }
      } catch (openAiErr) {
        console.error("OpenAI CGPA OCR fallback error:", openAiErr);
      }
    }

    if (!extractedText) {
      return NextResponse.json(
        { error: "Failed to extract grades from screenshot" },
        { status: 502 }
      );
    }

    const cleaned = extractedText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf("[");
      const end = cleaned.lastIndexOf("]");
      if (start === -1 || end <= start) {
        console.error("Failed to parse CGPA OCR output as JSON (length:", extractedText.length, ")");
        return NextResponse.json(
          { error: "AI failed to return valid JSON data" },
          { status: 422 }
        );
      }
      try {
        rawJson = JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        console.error("Failed to parse CGPA OCR JSON slice (length:", extractedText.length, ")");
        return NextResponse.json(
          { error: "AI failed to return valid JSON data" },
          { status: 422 }
        );
      }
    }

    if (!Array.isArray(rawJson)) {
      return NextResponse.json(
        { error: "Extracted data did not match expected transcript structure" },
        { status: 422 }
      );
    }

    // Validate each semester & course resiliently and derive authoritative SEU grade points server-side
    const normalized = rawJson
      .slice(0, 30)
      .map((semRaw) => {
        const semParsed = extractedSemesterSchema.safeParse(semRaw);
        if (!semParsed.success) return null;
        const courses = semParsed.data.courses
          .slice(0, 30)
          .map((cRaw) => {
            const cParsed = extractedCourseSchema.safeParse(cRaw);
            if (!cParsed.success) return null;
            const grade = normalizeTranscriptGrade(cParsed.data.grade);
            return {
              courseName: cParsed.data.courseName,
              credits: cParsed.data.credits,
              grade,
              gradePoint: getGradePoint(grade),
            };
          })
          .filter((c): c is NonNullable<typeof c> => c !== null);

        if (courses.length === 0) return null;
        return {
          name: semParsed.data.name,
          courses,
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    if (normalized.length === 0) {
      return NextResponse.json(
        { error: "Extracted data did not match expected transcript structure" },
        { status: 422 }
      );
    }

    return NextResponse.json({ data: normalized });
  } catch (err) {
    console.error("Extraction route error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
