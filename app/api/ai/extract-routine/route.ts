import { NextRequest, NextResponse } from "next/server";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { parseDataUriImage, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { readJsonBody } from "@/lib/read-json-body";
import {
  assertAiRouteAllowed,
  extractGeminiCandidateText,
  isTimeoutError,
  resolveLiveAiModels,
} from "@/lib/gemini-helpers";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const aiBlocked = await assertAiRouteAllowed(guard.user.role, [
      "/dashboard/advising",
      "/dashboard/routine",
    ]);
    if (aiBlocked) {
      return NextResponse.json({ error: aiBlocked.error }, { status: aiBlocked.status });
    }

    const rateLimitResult = await checkPersistentRateLimit(`extract-routine:${guard.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const dailyLimitResult = await checkPersistentRateLimit(
      `ai-extract-routine-daily:${guard.user.id}`,
      {
        maxRequests: 60,
        windowSeconds: 86_400,
      }
    );

    if (!dailyLimitResult.success) {
      return NextResponse.json(
        {
          error: `Daily Routine OCR limit reached. Try again in ${Math.ceil(dailyLimitResult.resetInSeconds / 60)} minutes.`,
        },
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

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "AI OCR service is not configured" }, { status: 503 });
    }

    const { geminiModel: liveGeminiModel } = await resolveLiveAiModels();
    const geminiModel = encodeURIComponent(liveGeminiModel);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
      {
        method: "POST",
        signal: AbortSignal.timeout(18_000),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          generationConfig: { temperature: 0.1 },
          contents: [
            {
              parts: [
                {
                  text: "You are an OCR and data extraction expert. I am providing you with a screenshot of my university course registration portal (Southeast University). Please extract all the course routine text EXACTLY as it is written in the image. Do not summarize or format it differently. Preserve the exact layout, especially lines that look like 'COURSE.SECTION [INITIALS] Faculty Name DAY # HH:MM ~ HH:MM @ ROOM'. Return ONLY the raw text without any markdown or introductory phrases.",
                },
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

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error("Gemini API error:", errorData);
      return NextResponse.json({ error: "Failed to extract text from image" }, { status: 502 });
    }

    const data = await response.json();
    const extractedText = extractGeminiCandidateText(data);
    if (!extractedText) {
      return NextResponse.json(
        { error: "No advising text could be extracted from this image. Try cropping closer." },
        { status: 502 }
      );
    }

    return NextResponse.json({ text: extractedText });
  } catch (err) {
    console.error("Extraction route error:", err);
    if (isTimeoutError(err)) {
      return NextResponse.json(
        { error: "AI OCR timed out while reading this image. Please try again." },
        { status: 504 }
      );
    }
    return NextResponse.json({ error: "Failed to extract routine text from image." }, { status: 502 });
  }
}
