import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireStudentOrAdmin = vi.fn();
const mockRequireAuthenticatedUser = vi.fn();
const mockRateLimit = vi.fn();
const mockUserFindUnique = vi.fn();
const mockReadPrivateFile = vi.fn();

vi.mock("@/lib/auth-guards", () => ({
  requireStudentOrAdmin: (...args: unknown[]) => mockRequireStudentOrAdmin(...args),
  requireAuthenticatedUser: (...args: unknown[]) => mockRequireAuthenticatedUser(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
    },
  },
}));

vi.mock("@/lib/storage", () => ({
  readPrivateFile: (...args: unknown[]) => mockReadPrivateFile(...args),
}));

import { POST as extractCgpaPost } from "@/app/api/ai/extract-cgpa/route";
import { GET as avatarGet } from "@/app/api/avatar/[userId]/route";
import { readJsonBody } from "@/lib/read-json-body";

const VALID_PNG_DATA_URI = `data:image/png;base64,${Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]).toString("base64")}`;

describe("API Route Security & Regression Tests", () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenAI = process.env.OPENAI_API_KEY;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRateLimit.mockResolvedValue({ success: true, remaining: 9, resetInSeconds: 60 });
    mockRequireStudentOrAdmin.mockResolvedValue({
      ok: true,
      user: { id: "clx1234567890abcdefghijkl", role: "STUDENT", name: "Test Student" },
    });
    mockRequireAuthenticatedUser.mockResolvedValue({
      ok: true,
      user: { id: "clx1234567890abcdefghijkl", role: "STUDENT", name: "Test Student" },
    });
  });

  afterEach(() => {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    if (prevOpenAI === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAI;
    globalThis.fetch = origFetch;
  });

  it("extract-cgpa returns 401 when unauthenticated and 503 when no AI keys configured", async () => {
    mockRequireStudentOrAdmin.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });

    const unauthReq = new NextRequest("http://localhost/api/ai/extract-cgpa", {
      method: "POST",
      body: JSON.stringify({ imageBase64: VALID_PNG_DATA_URI }),
    });
    expect((await extractCgpaPost(unauthReq)).status).toBe(401);

    mockRequireStudentOrAdmin.mockResolvedValueOnce({
      ok: false,
      status: 402,
      error: "An active SEU Companion Student Pass is required.",
    });
    const unpaidReq = new NextRequest("http://localhost/api/ai/extract-cgpa", {
      method: "POST",
      body: JSON.stringify({ imageBase64: VALID_PNG_DATA_URI }),
    });
    expect((await extractCgpaPost(unpaidReq)).status).toBe(402);

    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const unconfigReq = new NextRequest("http://localhost/api/ai/extract-cgpa", {
      method: "POST",
      body: JSON.stringify({ imageBase64: VALID_PNG_DATA_URI }),
    });
    expect((await extractCgpaPost(unconfigReq)).status).toBe(503);
  });

  it("extract-cgpa succeeds (HTTP 200) and normalizes SEU UGC grade points", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    {
                      name: "Spring 2026",
                      courses: [
                        { courseName: "CSE 261", credits: 3, grade: "A", gradePoint: 4.0 },
                        { courseName: "CSE 262", credits: 1.5, grade: "D", gradePoint: 1.0 },
                      ],
                    },
                  ]),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const req = new NextRequest("http://localhost/api/ai/extract-cgpa", {
      method: "POST",
      body: JSON.stringify({ imageBase64: VALID_PNG_DATA_URI }),
    });

    const res = await extractCgpaPost(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toHaveLength(1);
    expect(json.data[0].courses[0]).toMatchObject({
      courseName: "CSE 261",
      grade: "A",
      gradePoint: 3.75,
    });
    expect(json.data[0].courses[1]).toMatchObject({
      courseName: "CSE 262",
      grade: "D",
      gradePoint: 2.0,
    });
  });

  it("avatar route blocks unauthenticated callers and validates userId format", async () => {
    mockRequireAuthenticatedUser.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });

    const unauthRes = await avatarGet(new NextRequest("http://localhost/api/avatar/clx1234567890abcdefghijkl"), {
      params: Promise.resolve({ userId: "clx1234567890abcdefghijkl" }),
    });
    expect(unauthRes.status).toBe(401);

    const badIdRes = await avatarGet(new NextRequest("http://localhost/api/avatar/not-a-cuid"), {
      params: Promise.resolve({ userId: "../etc/passwd" }),
    });
    expect(badIdRes.status).toBe(400);
  });

  it("readJsonBody enforces hard byte limits while streaming", async () => {
    const smallReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ ok: true }),
    });
    const parsed = await readJsonBody(smallReq, 1024);
    expect(parsed).toEqual({ ok: true, value: { ok: true } });

    const bigReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ data: "x".repeat(500) }),
    });
    const rejected = await readJsonBody(bigReq, 100);
    expect(rejected).toEqual({ ok: false, status: 413 });
  });
});
