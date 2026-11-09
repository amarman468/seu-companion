import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimitResult = checkRateLimit(`extract-cgpa:${session.user.id}`, {
      maxRequests: 10,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const { imageBase64 } = await req.json();

    if (!imageBase64) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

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

Make sure to map the grades to gradePoints correctly (A+/A=4.0, A-=3.7, B+=3.3, B=3.0, B-=2.7, C+=2.3, C=2.0, D=1.0, F=0.0) if the screenshot only shows letters. Return ONLY raw JSON.`;

    let extractedText = "";

    if (process.env.OPENAI_API_KEY) {
      // Call OpenAI API
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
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
                  image_url: { url: imageBase64 }
                }
              ]
            }
          ],
          temperature: 0.1
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error("OpenAI API error:", errorData);
        return NextResponse.json({ error: errorData.error?.message || "Failed to extract text from image" }, { status: 500 });
      }

      const data = await response.json();
      extractedText = data.choices?.[0]?.message?.content || "[]";
    } else if (process.env.GEMINI_API_KEY) {
      // Call Google Gemini API
      const geminiModel = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const mimeMatch = imageBase64.match(/^data:(image\/\w+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
        {
          method: "POST",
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
                      mimeType,
                      data: base64Data
                    }
                  }
                ]
              }
            ]
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        console.error("Gemini API error:", errorData);
        return NextResponse.json({ error: "Failed to extract text from image" }, { status: 500 });
      }

      const data = await response.json();
      extractedText = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    } else {
      return NextResponse.json(
        { error: "AI OCR service not configured. Please set OPENAI_API_KEY or GEMINI_API_KEY in .env" },
        { status: 500 }
      );
    }
    
    // Clean up potential markdown wrapper just in case
    extractedText = extractedText.replace(/```json/g, "").replace(/```/g, "").trim();
    
    try {
      const parsedJson = JSON.parse(extractedText);
      return NextResponse.json({ data: parsedJson });
    } catch {
      console.error("Failed to parse AI output as JSON:", extractedText);
      return NextResponse.json({ error: "AI failed to return valid JSON data" }, { status: 500 });
    }
  } catch (err) {
    console.error("Extraction route error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
