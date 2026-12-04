import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { parseDataUriImage, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { z } from "zod";
import { readJsonBody } from "@/lib/read-json-body";

const extractedOutputSchema = z.array(
  z.object({
    name: z.string().trim().min(1).max(60).optional(),
    courses: z
      .array(
        z.object({
          courseName: z.string().trim().min(1).max(100),
          credits: z.number().min(0.25).max(12),
          grade: z.string().trim().min(1).max(5),
          gradePoint: z.number().min(0).max(4.0).optional(),
        })
      )
      .default([]),
  })
);

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role === "DRIVER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rateLimitResult = await checkPersistentRateLimit(`extract-cgpa:${session.user.id}`, {
      maxRequests: 10,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const body = await readJsonBody(req, 4_300_000);
    if (!body.ok) {
      return NextResponse.json({ error: body.status === 413 ? "Request body too large" : "Invalid JSON body" }, { status: body.status });
    }
    const imageBase64 = body.value && typeof body.value === "object" ? (body.value as { imageBase64?: unknown }).imageBase64 : undefined;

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

    const promptText = `You are an OCR and data extraction expert. I am providing you with a screenshot of a university student's academic portal (UMS) showing their grades.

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
        "gradePoint": 4.0
      }
    ]
  }
]

Map grades to gradePoints accurately (A+/A=4.0, A-=3.7, B+=3.3, B=3.0, B-=2.7, C+=2.3, C=2.0, D=1.0, F=0.0). Return ONLY raw JSON.`;

    let extractedText = "";

    if (process.env.GEMINI_API_KEY) {
      const geminiModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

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
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        extractedText = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error("Gemini API error:", errorData);
      }
    }

    if (!extractedText && process.env.OPENAI_API_KEY) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(18_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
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
        extractedText = data.choices?.[0]?.message?.content || "[]";
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error("OpenAI API error:", errorData);
      }
    }

    if (!extractedText) {
      return NextResponse.json(
        { error: "Failed to extract grades from screenshot" },
        { status: 502 }
      );
    } else {
      return NextResponse.json(
        { error: "AI OCR service is not configured on the server." },
        { status: 503 }
      );
    }

    extractedText = extractedText.replace(/```json/gi, "").replace(/```/g, "").trim();

    try {
      const rawJson = JSON.parse(extractedText);
      const validated = extractedOutputSchema.safeParse(rawJson);
      if (!validated.success) {
        return NextResponse.json(
          { error: "Extracted data did not match expected transcript structure" },
          { status: 422 }
        );
      }
      return NextResponse.json({ data: validated.data });
    } catch {
      console.error("Failed to parse AI output as JSON:", extractedText);
      return NextResponse.json(
        { error: "AI failed to return valid JSON data" },
        { status: 422 }
      );
    }
  } catch (err) {
    console.error("Extraction route error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
