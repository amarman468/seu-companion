import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { parseDataUriImage, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { readJsonBody } from "@/lib/read-json-body";
import {
  assertAiRouteAllowed,
  extractGeminiCandidateText,
  resolveLiveAiModels,
} from "@/lib/gemini-helpers";
import { getDhakaYear } from "@/lib/timezone";
import {
  ensureValidExamTimeRange,
  normalizeClockTo24h,
  normalizeCourseRoot,
  normalizeDateToIso,
  type ExamType,
} from "@/lib/exam-utils";

export const maxDuration = 60;

const nullishStr = (max: number, fallback: string) =>
  z.preprocess(
    (v) => (v == null ? undefined : typeof v === "number" ? String(v) : v),
    z.string().trim().max(max).optional().default(fallback)
  );

const extractedExamRowSchema = z.object({
  courseCode: z.preprocess(
    (v) => (typeof v === "number" ? String(v) : v),
    z.string().trim().min(2).max(40)
  ),
  courseTitle: nullishStr(140, ""),
  examType: nullishStr(30, "Final"),
  date: z.preprocess(
    (v) => (typeof v === "number" ? String(v) : v),
    z.string().trim().min(4).max(40)
  ),
  startTime: nullishStr(20, "09:00"),
  endTime: nullishStr(20, "11:00"),
  room: nullishStr(60, "TBA"),
  seatNumber: nullishStr(40, ""),
  faculty: nullishStr(100, "TBA"),
});

function normalizeExamType(raw?: string): ExamType {
  const low = (raw || "").toLowerCase();
  if (low.includes("mid")) return "Midterm";
  if (low.includes("lab")) return "Lab Exam";
  if (low.includes("quiz") || low.includes("ct")) return "Quiz";
  return "Final";
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const aiBlocked = await assertAiRouteAllowed(guard.user.role, "/dashboard/exams");
    if (aiBlocked) {
      return NextResponse.json({ error: aiBlocked.error }, { status: aiBlocked.status });
    }

    const rateLimitResult = await checkPersistentRateLimit(`extract-exam:${guard.user.id}`, {
      maxRequests: 25,
      windowSeconds: 60,
    });
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many OCR requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const dailyLimitResult = await checkPersistentRateLimit(`ai-extract-exam-daily:${guard.user.id}`, {
      maxRequests: 60,
      windowSeconds: 86_400,
    });
    if (!dailyLimitResult.success) {
      return NextResponse.json(
        {
          error: `Daily Exam OCR limit reached. Try again in ${Math.ceil(dailyLimitResult.resetInSeconds / 60)} minutes.`,
        },
        { status: 429 }
      );
    }

    if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "AI Exam OCR service is not configured on the server." },
        { status: 503 }
      );
    }

    const body = await readJsonBody(req, 4_300_000);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.status === 413 ? "Image too large (max 3MB)" : "Invalid JSON body" },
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

    const currentYear = getDhakaYear();
    const promptText = `You are an OCR and academic exam schedule parser for Southeast University (SEU), Bangladesh.
I am providing a screenshot of a university exam routine, UMS exam schedule, admit card, or seat plan table.

Extract EVERY exam row visible in the image and return ONLY a raw JSON array (no markdown fences, no commentary) matching this schema:
[
  {
    "courseCode": "CSE261",
    "courseTitle": "Data Structures",
    "examType": "Midterm" | "Final" | "Lab Exam" | "Quiz",
    "date": "YYYY-MM-DD",
    "startTime": "HH:mm",
    "endTime": "HH:mm",
    "room": "SEU502",
    "seatNumber": "",
    "faculty": "[GMRN] Gazi Maliha Raisa Noor"
  }
]

Rules:
- Convert any date format (e.g. "18 Dec 2026", "18/12/26", "Dec 18") into ISO "YYYY-MM-DD" (assume year ${currentYear} if omitted).
- Convert 12-hour AM/PM times (e.g. "9:30 AM - 11:30 AM" or "2:00 PM - 4:00 PM") to 24-hour "HH:mm" ("09:30", "11:30", "14:00", "16:00").
- Drop any section number after '.' or in parentheses from "courseCode" (e.g., "CSE359.1" -> "CSE359", "CSE261 (2)" -> "CSE261").
- If faculty shows both initials and full name (e.g. "[GMRN] Gazi Maliha Raisa Noor"), preserve BOTH verbatim in "faculty".
- If room, seatNumber, or faculty is missing, use "TBA" for room/faculty and "" for seatNumber.
- Return [] if no exam schedule entries exist in the image.`;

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
            signal: AbortSignal.timeout(22_000),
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
          console.error("Gemini Exam OCR error:", errorData);
        }
      } catch (geminiErr) {
        console.error("Gemini Exam OCR failed, trying fallback if configured:", geminiErr);
      }
    }

    if (!extractedText && process.env.OPENAI_API_KEY) {
      try {
        const safeDataUri = `data:${parsedImage.contentType};base64,${parsedImage.buffer.toString("base64")}`;
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          signal: AbortSignal.timeout(22_000),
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
                  { type: "image_url", image_url: { url: safeDataUri } },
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
          console.error(
            `OpenAI Exam OCR fallback HTTP ${response.status}:`,
            (await response.text()).slice(0, 300)
          );
        }
      } catch (openAiErr) {
        console.error("OpenAI Exam OCR fallback error:", openAiErr);
      }
    }

    if (!extractedText) {
      return NextResponse.json(
        { error: "Could not read exam entries from this screenshot. Try a clearer crop." },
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
        return NextResponse.json(
          { error: "AI returned an unreadable exam routine format. Try cropping tighter." },
          { status: 422 }
        );
      }
      try {
        rawJson = JSON.parse(cleaned.slice(start, end + 1));
      } catch (parseErr) {
        console.error("Exam OCR returned malformed JSON:", parseErr);
        return NextResponse.json(
          { error: "AI returned malformed JSON for this screenshot." },
          { status: 422 }
        );
      }
    }

    if (!Array.isArray(rawJson)) {
      return NextResponse.json(
        { error: "Extracted screenshot data did not match exam schedule fields." },
        { status: 422 }
      );
    }

    const validRows: Array<z.infer<typeof extractedExamRowSchema>> = [];
    for (const item of rawJson.slice(0, 200)) {
      const rowParsed = extractedExamRowSchema.safeParse(item);
      if (rowParsed.success) {
        validRows.push(rowParsed.data);
      }
      if (validRows.length >= 120) break;
    }

    const normalized = validRows
      .map((row) => {
        const isoDate = normalizeDateToIso(row.date);
        if (!isoDate) return null;
        const rawStart = normalizeClockTo24h(row.startTime, "09:00");
        const rawEnd = normalizeClockTo24h(row.endTime, "11:00");
        const { startTime, endTime } = ensureValidExamTimeRange(rawStart, rawEnd);
        const code = normalizeCourseRoot(row.courseCode);
        return {
          courseCode: code,
          courseTitle: row.courseTitle.trim() || code,
          examType: normalizeExamType(row.examType),
          date: isoDate,
          startTime,
          endTime,
          room: row.room.trim() || "TBA",
          seatNumber: row.seatNumber.trim(),
          faculty: row.faculty.trim() || "TBA",
          notes: "",
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (rawJson.length > 0 && normalized.length === 0) {
      console.warn(
        `Exam OCR parsed ${rawJson.length} raw row(s) but 0 passed date/schema validation.`
      );
      return NextResponse.json(
        {
          error:
            "Could not extract valid exam dates from this screenshot. Try cropping tighter around the exam table.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ exams: normalized });
  } catch (err) {
    console.error("Exam extraction route error:", err);
    return NextResponse.json({ error: "Failed to parse exam screenshot" }, { status: 500 });
  }
}
