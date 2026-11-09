import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { GoogleGenAI, Type, Content, Tool } from "@google/genai";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    // Authentication check — only logged-in users can use the AI
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Rate limiting — max 20 requests per minute per user
    const rateLimitResult = checkRateLimit(`ai-chat:${session.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60,
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rateLimitResult.resetInSeconds} seconds.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { messages, provider = "gemini", fileBase64, fileType } = body;

    interface IncomingMessage {
      role?: string;
      content?: string;
    }

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Invalid messages format" }, { status: 400 });
    }

    const typedMessages = messages as IncomingMessage[];
    const lastMessage = typedMessages[typedMessages.length - 1];
    const userPrompt = lastMessage?.content || "";

    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;

    // Fetch User Context
    const userProfile = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { department: true }
    });
    
    const classes = await prisma.classSchedule.findMany({
      where: { userId: session.user.id }
    });
    
    const assignments = await prisma.assignment.findMany({
      where: { userId: session.user.id, status: { not: "DONE" } }
    });

    // Fetch Semesters to calculate CGPA
    const semesters = await prisma.semesterRecord.findMany({
      where: { userId: session.user.id }
    });
    let totalCredits = 0;
    let totalPoints = 0;
    semesters.forEach(sem => {
      if (sem.gpa && sem.totalCredits) {
        totalCredits += sem.totalCredits;
        totalPoints += (sem.gpa * sem.totalCredits);
      }
    });
    const cgpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : "Not available yet";

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const userContextStr = `
--- User Context ---
Name: ${userProfile?.name || "Student"}
Department: ${userProfile?.department?.name || "Unknown"}
Student ID: ${userProfile?.studentId || "Unknown"}
Current CGPA: ${cgpa}
Upcoming Classes: ${classes.length ? classes.map(c => `${c.courseName} on ${dayNames[c.dayOfWeek]} at ${c.startTime}`).join(", ") : "None"}
Pending Assignments: ${assignments.length ? assignments.map(a => `'${a.title}' due ${new Date(a.dueDate).toLocaleDateString()}`).join(", ") : "None"}
--------------------
`;

    const systemInstruction = `You are the SEU Companion AI, a helpful, encouraging, and intelligent academic assistant for Southeast University (SEU) students in Dhaka, Bangladesh.\n${userContextStr}`;

    try {
      if (provider === "groq" && groqKey) {
        interface GroqMessage {
          role: string;
          content?: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
          tool_call_id?: string;
          [key: string]: unknown;
        }

        const hasAttachment = !!fileBase64;
        const groqMessages: GroqMessage[] = typedMessages.map((m) => {
          if (m.role === "assistant") return { role: "assistant", content: m.content || "" };
          if (m === lastMessage && hasAttachment) {
            return {
              role: "user",
              content: [
                { type: "text", text: m.content || "Analyze this image" },
                {
                  type: "image_url",
                  image_url: { url: fileBase64 }
                }
              ]
            };
          }
          return { role: "user", content: m.content || "" };
        });

        groqMessages.unshift({
          role: "system",
          content: systemInstruction
        });

        const tools = [
          {
            type: "function",
            function: {
              name: "search_seu_resources",
              description: "Search SEU Companion resources (notes, past papers) for the user",
              parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] }
            }
          },
          {
            type: "function",
            function: {
              name: "add_assignment",
              description: "Add a new assignment/task for the user",
              parameters: { 
                type: "object", 
                properties: { title: { type: "string" }, dueDate: { type: "string", description: "ISO 8601 date string" } }, 
                required: ["title", "dueDate"] 
              }
            }
          }
        ];

        const groqModel = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

        let response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: groqModel,
            messages: groqMessages,
            temperature: 0.7,
            max_tokens: 1500,
            tools: tools
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(`Groq API error: ${errData.error?.message || errData.message || JSON.stringify(errData)}`);
        }

        let data = await response.json();
        
        // Handle Tool Calls
        if (data.choices?.[0]?.finish_reason === "tool_calls") {
          const message = data.choices[0].message;
          groqMessages.push(message);
          
          for (const toolCall of message.tool_calls) {
            const args = JSON.parse(toolCall.function.arguments);
            let toolResult = "";
            
            if (toolCall.function.name === "search_seu_resources") {
              const res = await prisma.resource.findMany({
                where: { title: { contains: args.query, mode: "insensitive" } },
                take: 3
              });
              toolResult = res.length ? JSON.stringify(res) : "No resources found.";
            } else if (toolCall.function.name === "add_assignment") {
              const newAssig = await prisma.assignment.create({
                data: {
                  userId: session.user.id,
                  title: args.title,
                  dueDate: new Date(args.dueDate),
                  status: "TODO"
                }
              });
              toolResult = `Successfully added assignment: ${newAssig.title}`;
            }

            groqMessages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: toolResult
            });
          }

          // Second round trip
          response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${groqKey}` },
            body: JSON.stringify({ model: groqModel, messages: groqMessages, temperature: 0.7 })
          });
          data = await response.json();
        }

        return NextResponse.json({ reply: data.choices?.[0]?.message?.content || "No response generated." });

      } else if (provider === "gemini" && geminiKey) {
        const genAI = new GoogleGenAI({ apiKey: geminiKey });
        
        const contents: Content[] = typedMessages.map((m) => {
          if (m === lastMessage && fileBase64) {
            const base64Data = fileBase64.split(",")[1] || fileBase64;
            return {
              role: m.role === "assistant" ? "model" : "user",
              parts: [
                { text: m.content || "Analyze this document/media" },
                { inlineData: { data: base64Data, mimeType: fileType || "image/jpeg" } }
              ]
            };
          }
          return {
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content || "" }]
          };
        });

        const tools: Tool[] = [{
          functionDeclarations: [
            {
              name: "search_seu_resources",
              description: "Search SEU Companion resources (notes, past papers) for the user",
              parameters: {
                type: Type.OBJECT,
                properties: { query: { type: Type.STRING } },
                required: ["query"]
              }
            },
            {
              name: "add_assignment",
              description: "Add a new assignment/task for the user",
              parameters: { 
                type: Type.OBJECT, 
                properties: {
                  title: { type: Type.STRING },
                  dueDate: { type: Type.STRING, description: "ISO 8601 date string" }
                }, 
                required: ["title", "dueDate"] 
              }
            }
          ]
        }];

        const geminiModel = process.env.GEMINI_MODEL || "gemini-2.0-flash";

        let response = await genAI.models.generateContent({
          model: geminiModel,
          contents: contents,
          config: {
            systemInstruction: systemInstruction,
            tools: tools
          }
        });

        if (response.functionCalls?.length) {
          const functionCall = response.functionCalls[0];
          const args = (functionCall.args || {}) as Record<string, string>;
          let toolResult = "";

          if (functionCall.name === "search_seu_resources") {
            const res = await prisma.resource.findMany({
              where: { title: { contains: args.query || "", mode: "insensitive" } },
              take: 3
            });
            toolResult = res.length ? JSON.stringify(res) : "No resources found.";
          } else if (functionCall.name === "add_assignment") {
            const newAssig = await prisma.assignment.create({
              data: {
                userId: session.user.id,
                title: args.title || "Untitled Assignment",
                dueDate: args.dueDate ? new Date(args.dueDate) : new Date(),
                status: "TODO"
              }
            });
            toolResult = `Successfully added assignment: ${newAssig.title}`;
          }

          const candidateContent = response.candidates?.[0]?.content;
          if (candidateContent) {
            contents.push(candidateContent);
          }
          contents.push({
            role: "user",
            parts: [{
              functionResponse: {
                name: functionCall.name,
                response: { result: toolResult }
              }
            }]
          });

          response = await genAI.models.generateContent({
            model: geminiModel,
            contents: contents,
            config: { systemInstruction, tools }
          });
        }

        return NextResponse.json({ reply: response.text });
      }
    } catch (err: unknown) {
      console.error("AI API call failed, falling back to local assistant:", err);
      // Fall through to offline local assistant below
    }

    // Intelligent Built-in SEU Knowledge Assistant Fallback
    const lower = userPrompt.toLowerCase();
    let reply = "";

    if (lower.includes("cgpa") || lower.includes("grade") || lower.includes("gpa")) {
      reply = `### SEU Grading System Overview 🎓

At Southeast University, your GPA is calculated on a **4.00 scale**:

| Grade | Grade Point | Marks Range |
|-------|------------|-------------|
| **A+** | **4.00** | 97% – 100% |
| **A** | **4.00** | 90% – 96% |
| **A-** | **3.70** | 85% – 89% |
| **B+** | **3.30** | 80% – 84% |
| **B** | **3.00** | 75% – 79% |
| **B-** | **2.70** | 70% – 74% |
| **C+** | **2.30** | 65% – 69% |
| **C** | **2.00** | 60% – 64% |
| **D** | **1.00** | 50% – 59% |
| **F** | **0.00** | Below 50% |

💡 **Pro-Tip:** Check out the **CGPA Calculator** in your dashboard menu to calculate your semester GPA and simulate "What-If" target scenarios!`;
    } else if (lower.includes("bus") || lower.includes("transport") || lower.includes("route")) {
      reply = `### SEU Student Transportation & Bus Routes 🚌

SEU operates student bus services connecting major Dhaka hubs to the Tejgaon permanent campus:

1. **Route 1 (Uttara - Tejgaon)**: House Building ➔ Azampur ➔ Airport ➔ Khilkhet ➔ Mohakhali ➔ SEU Campus.
2. **Route 2 (Mirpur - Tejgaon)**: Mirpur 10 ➔ Kazipara ➔ Shewrapara ➔ Agargaon ➔ Farmgate ➔ SEU Campus.
3. **Route 3 (Jatrabari - Tejgaon)**: Jatrabari ➔ Sayedabad ➔ Malibagh ➔ Moghbazar ➔ SEU Campus.

⏱️ **Morning departures** are usually between 7:00 AM – 7:30 AM depending on route. Check our **Bus Tracker** tab for live crowdsourced student updates!`;
    } else if (lower.includes("binary tree") || lower.includes("tree")) {
      reply = `### Binary Trees — Key Concepts 🌳

A **Binary Tree** is a hierarchical data structure where each node has at most two children:
- Left child
- Right child

#### Key Varieties:
- **Full Binary Tree**: Every node has 0 or 2 children.
- **Complete Binary Tree**: All levels are completely filled except possibly the last level.
- **Binary Search Tree (BST)**: Left subtree values < Root value < Right subtree values.

#### Common Traversals:
\`\`\`cpp
// Inorder: Left -> Root -> Right (Produces sorted order in BST)
void inorder(Node* root) {
    if (!root) return;
    inorder(root->left);
    cout << root->val << " ";
    inorder(root->right);
}
\`\`\`

Would you like practice MCQs or flashcards on this topic?`;
    } else if (lower.includes("polymorphism") || lower.includes("oop")) {
      reply = `### Polymorphism in Object-Oriented Programming (OOP) ⚡

**Polymorphism** ("many forms") allows objects of different classes to be treated as objects of a common superclass.

#### 1. Compile-Time Polymorphism (Static / Early Binding)
Achieved via **Method Overloading** or **Operator Overloading**:
\`\`\`java
class MathUtils {
    int add(int a, int b) { return a + b; }
    double add(double a, double b) { return a + b; }
}
\`\`\`

#### 2. Run-Time Polymorphism (Dynamic / Late Binding)
Achieved via **Method Overriding** using inheritance:
\`\`\`java
class Animal {
    void makeSound() { System.out.println("Animal sound"); }
}
class Cat extends Animal {
    @Override
    void makeSound() { System.out.println("Meow"); }
}
\`\`\`

Key benefit: **Code reusability and extensible architecture**!`;
    } else if (lower.includes("quiz") || lower.includes("mcq")) {
      reply = `### Quick Practice Quiz: Database Normalization 📝

**Q1: Which normal form eliminates partial dependency where a non-prime attribute depends on part of a composite primary key?**
- A) 1NF
- B) 2NF
- C) 3NF
- D) BCNF

**Q2: Which normal form guarantees no transitive dependencies (X → Y and Y → Z)?**
- A) 1NF
- B) 2NF
- C) 3NF
- D) 4NF

**Q3: A table has multivalued attributes (e.g. multiple phone numbers in one cell). What is violated?**
- A) 1NF
- B) 2NF
- C) 3NF
- D) BCNF

*(Reply with your answers A, B, or C, and I will grade them!)*`;
    } else {
      const isGroq = provider === "groq";
      reply = `### SEU Academic Assistant 🎓

Thank you for your question: **"${userPrompt}"**

Here is a structured overview to help you master this:

1. **Core Concept:** Break complex assignments into small, verifiable modular steps.
2. **Key Formulas / Definitions:** Make sure you refer to your course syllabus and instructor slides available in the **Resources** section.
3. **Next Steps:**
   - Ask for a step-by-step tutorial or sample code
   - Request practice questions with answers
   - Create flashcards for revision

*(Note: To connect real-time ${isGroq ? "Groq" : "Gemini"} AI capabilities with unrestricted questions and file processing, add \`${isGroq ? "GROQ_API_KEY" : "GEMINI_API_KEY"}\` to your environment variables (e.g., Vercel settings or \`.env.local\`)!)*`;
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("AI Assistant API error:", error);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
