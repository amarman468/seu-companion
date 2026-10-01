import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { imageBase64 } = await req.json();

    if (!imageBase64) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "OpenAI API key not configured" }, { status: 500 });
    }

    // Call OpenAI API
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `You are an OCR and data extraction expert. I am providing you with a screenshot of a university student's academic portal (UMS) showing their grades.
                  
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

Make sure to map the grades to gradePoints correctly (A+/A=4.0, A-=3.7, B+=3.3, B=3.0, B-=2.7, C+=2.3, C=2.0, D=1.0, F=0.0) if the screenshot only shows letters. Return ONLY raw JSON.`
              },
              {
                type: "image_url",
                image_url: {
                  url: imageBase64
                }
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
    let extractedText = data.choices?.[0]?.message?.content || "[]";
    
    // Clean up potential markdown wrapper just in case
    extractedText = extractedText.replace(/```json/g, "").replace(/```/g, "").trim();
    
    try {
      const parsedJson = JSON.parse(extractedText);
      return NextResponse.json({ data: parsedJson });
    } catch (err) {
      console.error("Failed to parse AI output as JSON:", extractedText);
      return NextResponse.json({ error: "AI failed to return valid JSON data" }, { status: 500 });
    }
  } catch (err) {
    console.error("Extraction route error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
