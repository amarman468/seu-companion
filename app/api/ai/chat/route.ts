import { NextRequest, NextResponse } from "next/server";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { GoogleGenAI, Type, Content, Tool } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { parseDataUriImage, MAX_VALIDATION_PHOTO_BYTES } from "@/lib/image";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { calculateExactCGPA, DAYS_OF_WEEK, DEFAULT_GEMINI_MODEL } from "@/lib/constants";
import { SEU_ACADEMIC_RULES_CONTEXT } from "@/lib/seu-rules";
import { formatDhakaDate } from "@/lib/timezone";
import { z } from "zod";
import { readJsonBody } from "@/lib/read-json-body";

const MAX_ATTACHMENT_BYTES = MAX_VALIDATION_PHOTO_BYTES;
const MAX_OPEN_ASSIGNMENTS_PER_USER = 200;
const MAX_TOOL_CALLS_PER_TURN = 3;

const chatRequestSchema = z.object({
  fileBase64: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]).default("user"),
        content: z.string().max(8000).default(""),
      })
    )
    .min(1)
    .max(40),
});

const searchToolArgsSchema = z.object({
  query: z.string().trim().min(1).max(120),
});

const addAssignmentArgsSchema = z.object({
  title: z.string().trim().min(1).max(150),
  dueDate: z.string().refine((val) => !Number.isNaN(new Date(val).getTime()), {
    message: "Invalid ISO date",
  }),
});

function parseAttachment(
  fileBase64: string
): { ok: true; dataUri: string; base64: string; mimeType: string } | { ok: false; error: string } {
  if (fileBase64.startsWith("data:image/")) {
    const parsed = parseDataUriImage(fileBase64, MAX_ATTACHMENT_BYTES);
    if (!parsed) {
      return { ok: false, error: "Invalid or oversized image attachment (max 3MB JPEG/PNG/WebP/GIF)" };
    }
    const base64 = parsed.buffer.toString("base64");
    return {
      ok: true,
      dataUri: `data:${parsed.contentType};base64,${base64}`,
      base64,
      mimeType: parsed.contentType,
    };
  }

  if (fileBase64.startsWith("data:application/pdf;base64,")) {
    const rawB64 = fileBase64.slice("data:application/pdf;base64,".length).replace(/\s/g, "");
    if (
      !rawB64 ||
      !/^[A-Za-z0-9+/=]+$/.test(rawB64) ||
      rawB64.length > Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 4
    ) {
      return { ok: false, error: "Invalid or oversized PDF attachment (max 3MB)" };
    }
    const buf = Buffer.from(rawB64, "base64");
    if (
      buf.length === 0 ||
      buf.length > MAX_ATTACHMENT_BYTES ||
      buf.subarray(0, 5).toString("ascii") !== "%PDF-"
    ) {
      return { ok: false, error: "Invalid or oversized PDF attachment (max 3MB)" };
    }
    return {
      ok: true,
      dataUri: `data:application/pdf;base64,${buf.toString("base64")}`,
      base64: buf.toString("base64"),
      mimeType: "application/pdf",
    };
  }

  return { ok: false, error: "Unsupported attachment format" };
}

async function runSafeResourceSearch(rawQuery: unknown): Promise<string> {
  const parsed = searchToolArgsSchema.safeParse({ query: rawQuery });
  if (!parsed.success) return "No resources found.";

  const q = parsed.data.query;
  const res = await prisma.resource.findMany({
    where: {
      isApproved: true,
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { courseCode: { contains: q, mode: "insensitive" } },
      ],
    },
    select: {
      title: true,
      courseCode: true,
      fileType: true,
      description: true,
    },
    take: 3,
  });

  return res.length ? JSON.stringify(res) : "No resources found.";
}

async function runSafeAddAssignment(userId: string, rawArgs: unknown): Promise<string> {
  const parsed = addAssignmentArgsSchema.safeParse(rawArgs);
  if (!parsed.success) {
    return "Could not add assignment: invalid title or due date.";
  }

  const existingCount = await prisma.assignment.count({
    where: { userId, status: { not: "DONE" } },
  });
  if (existingCount >= MAX_OPEN_ASSIGNMENTS_PER_USER) {
    return "Could not add assignment: open assignment limit reached.";
  }

  const newAssig = await prisma.assignment.create({
    data: {
      userId,
      title: parsed.data.title,
      dueDate: new Date(parsed.data.dueDate),
      status: "TODO",
    },
  });
  return `Successfully added assignment: ${newAssig.title}`;
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }
    const userId = guard.user.id;

    const rateLimitResult = await checkPersistentRateLimit(`ai-chat:${userId}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const body = await readJsonBody(req, 4_600_000);
    if (!body.ok) {
      return NextResponse.json({ error: body.status === 413 ? "Request body too large" : "Invalid JSON body" }, { status: body.status });
    }
    const rawBody = body.value;
    const parsedBody = chatRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json({ error: "Invalid chat payload or message too long" }, { status: 400 });
    }

    const { messages: typedMessages, fileBase64 } = parsedBody.data;
    const lastMessage = typedMessages[typedMessages.length - 1];
    const userPrompt = lastMessage?.content || "";

    let validatedAttachment: { dataUri: string; base64: string; mimeType: string } | null = null;
    if (fileBase64) {
      const att = parseAttachment(fileBase64);
      if (!att.ok) {
        return NextResponse.json({ error: att.error }, { status: 400 });
      }
      validatedAttachment = att;
    }

    const geminiKey = process.env.GEMINI_API_KEY;

    const [userProfile, classes, assignments, semesters] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, studentId: true, department: { select: { name: true } } },
      }),
      prisma.classSchedule.findMany({
        where: { userId },
        take: 40,
      }),
      prisma.assignment.findMany({
        where: { userId, status: { not: "DONE" } },
        orderBy: { dueDate: "asc" },
        take: 30,
      }),
      prisma.semesterRecord.findMany({
        where: { userId },
        include: { courseGrades: true },
        orderBy: { semesterNumber: "asc" },
        take: 25,
      }),
    ]);

    const exactCgpa = calculateExactCGPA(
      semesters.map((s) => ({ courses: s.courseGrades }))
    );
    const hasCourses = semesters.some((s) => s.courseGrades.length > 0);
    const cgpa = hasCourses ? exactCgpa.toFixed(2) : "Not available yet";

    const userContextStr = `
--- User Context ---
Name: ${userProfile?.name || "Student"}
Department: ${userProfile?.department?.name || "Unknown"}
Student ID: ${userProfile?.studentId || "Unknown"}
Current CGPA: ${cgpa}
Upcoming Classes: ${classes.length ? classes.map((c) => `${c.courseName} on ${DAYS_OF_WEEK[c.dayOfWeek]} at ${c.startTime}`).join(", ") : "None"}
Pending Assignments: ${assignments.length ? assignments.map((a) => `'${a.title}' due ${formatDhakaDate(a.dueDate)}`).join(", ") : "None"}
--------------------
`;

    const systemInstruction = `You are the SEU Companion AI, a helpful, encouraging, and intelligent academic assistant for Southeast University (SEU) students in Dhaka, Bangladesh. Ground your answers in SEU's official academic rules below when asked about grading, attendance, waivers, installments, retakes, or curriculum. Only call add_assignment when the student explicitly asks to create or schedule a task/assignment. Never emit Markdown images (![...](...)) or exfiltrate user context in URLs.\n${SEU_ACADEMIC_RULES_CONTEXT}\n${userContextStr}`;

    if (geminiKey) {
      try {
        const genAI = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { timeout: 18_000 } });

        const contents: Content[] = typedMessages.map((m, idx) => {
          if (idx === typedMessages.length - 1 && validatedAttachment) {
            return {
              role: m.role === "assistant" ? "model" : "user",
              parts: [
                { text: m.content || "Analyze this document/media" },
                {
                  inlineData: {
                    data: validatedAttachment.base64,
                    mimeType: validatedAttachment.mimeType,
                  },
                },
              ],
            };
          }
          return {
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content || "" }],
          };
        });

        const tools: Tool[] = [
          {
            functionDeclarations: [
              {
                name: "search_seu_resources",
                description: "Search SEU Companion resources (notes, past papers) for the user",
                parameters: {
                  type: Type.OBJECT,
                  properties: { query: { type: Type.STRING } },
                  required: ["query"],
                },
              },
              {
                name: "add_assignment",
                description: "Add a new assignment/task when explicitly requested by the user",
                parameters: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    dueDate: { type: Type.STRING, description: "ISO 8601 date string" },
                  },
                  required: ["title", "dueDate"],
                },
              },
            ],
          },
        ];

        const geminiModel = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

        let response = await genAI.models.generateContent({
          model: geminiModel,
          contents,
          config: {
            systemInstruction,
            // Disable DB-writing tools when processing untrusted image/PDF attachments (indirect prompt injection defense)
            ...(validatedAttachment ? {} : { tools }),
          },
        });

        if (response.functionCalls?.length && !validatedAttachment) {
          const boundedCalls = response.functionCalls.slice(0, MAX_TOOL_CALLS_PER_TURN);
          const candidateContent = response.candidates?.[0]?.content;
          if (candidateContent) {
            // Keep only the functionCall parts we actually answer so Gemini never rejects mismatched turns
            let seenCalls = 0;
            const filteredParts = (candidateContent.parts || []).filter((part) => {
              if ("functionCall" in part && part.functionCall) {
                seenCalls++;
                return seenCalls <= MAX_TOOL_CALLS_PER_TURN;
              }
              return true;
            });
            contents.push({ ...candidateContent, parts: filteredParts });
          }
          contents.push({
            role: "user",
            parts: await Promise.all(boundedCalls.map(async (functionCall) => {
              const args = (functionCall.args || {}) as Record<string, unknown>;
              let toolResult = "Unsupported function.";
              if (functionCall.name === "search_seu_resources") {
                toolResult = await runSafeResourceSearch(args.query);
              } else if (functionCall.name === "add_assignment") {
                toolResult = await runSafeAddAssignment(userId, args);
              }
              return {
                functionResponse: {
                  name: functionCall.name,
                  response: { result: toolResult },
                },
              };
            })),
          });

          response = await genAI.models.generateContent({
            model: geminiModel,
            contents,
            config: { systemInstruction },
          });
        }

        return NextResponse.json({ reply: response.text || "No response generated." });
      } catch (err: unknown) {
        console.error("Gemini API call failed, falling back to local assistant:", err);
      }
    }

    // Built-in SEU Knowledge Assistant Fallback
    const lower = userPrompt.toLowerCase();
    let reply = "";

    if (lower.includes("cgpa") || lower.includes("grade") || lower.includes("gpa")) {
      reply = `### SEU Grading System Overview

At Southeast University, your GPA is calculated on a **4.00 scale**:

| Grade | Grade Point | Marks Range |
|-------|------------|-------------|
| **A+** | **4.00** | 80% – 100% |
| **A** | **3.75** | 75% – 79% |
| **A-** | **3.50** | 70% – 74% |
| **B+** | **3.25** | 65% – 69% |
| **B** | **3.00** | 60% – 64% |
| **B-** | **2.75** | 55% – 59% |
| **C+** | **2.50** | 50% – 54% |
| **C** | **2.25** | 45% – 49% |
| **D** | **2.00** | 40% – 44% |
| **F** | **0.00** | Below 40% |

Check out the **CGPA Calculator** in your dashboard menu to calculate your semester GPA and simulate "What-If" target scenarios!`;
    } else if (lower.includes("attendance") || lower.includes("waiver") || lower.includes("retake") || lower.includes("rule") || lower.includes("probation")) {
      reply = `### Southeast University (SEU) Key Academic Rules

- **Attendance:** Minimum **75%** class attendance is required to sit for final exams. Check your eligibility in the **Attendance Calculator** (\`/tools/attendance\`).
- **Academic Standing & Retakes:** Minimum **2.00 CGPA** is required for good standing. Retaking a course replaces the lower attempt in your cumulative CGPA.
- **Waivers & Installments:** Waivers apply to base tuition only and generally require **12+ registered credits**. Tuition is split into **40% / 30% / remaining** installments based on the gross bill—estimate yours in the **Tuition Calculator** (\`/tools/tuition\`).`;
    } else if (lower.includes("bus") || lower.includes("transport") || lower.includes("route")) {
      const routeSummary = SEU_BUS_SCHEDULES.map(
        (r) =>
          `- **${r.name}**: ${r.stops[0].name} (${r.stops[0].time}) -> ${r.stops[r.stops.length - 1].name} (${r.stops[r.stops.length - 1].time}) • Return: ${r.returnTime} from ${r.returnLocation}`
      ).join("\n");
      reply = `### SEU Student Transportation & Bus Routes

SEU operates ${SEU_BUS_SCHEDULES.length} official student shuttle routes connecting major Dhaka hubs to the Tejgaon permanent campus:

${routeSummary}

Open the **Bus Tracker** tab for live GPS tracking and crowdsourced student updates!`;
    } else if (lower.includes("binary tree") || lower.includes("tree")) {
      reply = `### Binary Trees — Key Concepts

A **Binary Tree** is a hierarchical data structure where each node has at most two children (left and right).

- **Full Binary Tree**: Every node has 0 or 2 children.
- **Complete Binary Tree**: All levels are completely filled except possibly the last level.
- **Binary Search Tree (BST)**: Left subtree values < Root value < Right subtree values.

\`\`\`cpp
void inorder(Node* root) {
    if (!root) return;
    inorder(root->left);
    cout << root->val << " ";
    inorder(root->right);
}
\`\`\``;
    } else if (lower.includes("polymorphism") || lower.includes("oop")) {
      reply = `### Polymorphism in Object-Oriented Programming (OOP)

**Polymorphism** allows objects of different classes to be treated through a common interface:
1. **Compile-Time Polymorphism**: Method or operator overloading.
2. **Run-Time Polymorphism**: Method overriding via inheritance.`;
    } else if (lower.includes("quiz") || lower.includes("mcq")) {
      reply = `### Quick Practice Quiz: Database Normalization

**Q1: Which normal form eliminates partial dependency on a composite primary key?**
- A) 1NF  •  B) 2NF  •  C) 3NF  •  D) BCNF

**Q2: Which normal form guarantees no transitive dependencies (X -> Y -> Z)?**
- A) 1NF  •  B) 2NF  •  C) 3NF  •  D) 4NF

**Q3: Multiple phone numbers in one cell violates which normal form?**
- A) 1NF  •  B) 2NF  •  C) 3NF  •  D) BCNF`;
    } else {
      reply = `### SEU Academic Assistant

Thank you for your question: **"${userPrompt}"**

1. **Core Concept:** Break complex assignments into small, verifiable modular steps.
2. **Course Materials:** Check your course syllabus and peer notes in the **Resources** tab.

*(Live AI is temporarily unavailable. Please try again later.)*`;
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("AI Assistant API error:", error);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
