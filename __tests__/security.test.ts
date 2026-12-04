import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({
  default: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));
import { signDriverToken, verifyDriverToken, verifyDriverPin } from "@/lib/driver-auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import prisma from "@/lib/prisma";
import { detectImageType, parseDataUriImage, validateImageBuffer } from "@/lib/image";
import { getGradePoint, calculateGPA, calculateExactCGPA } from "@/lib/constants";
import { getDhakaNow } from "@/lib/timezone";

describe("Driver HMAC Authentication & PIN Verification", () => {
  it("generates an expiring HMAC token and verifies it", () => {
    const sessionId = "session_test_123";
    const routeId = "1";
    const token = signDriverToken(sessionId, routeId);

    expect(token).toMatch(/^\d+\.[0-9a-f]{64}$/);
    expect(verifyDriverToken(sessionId, routeId, token)).toBe(true);
  });

  it("rejects expired, forged, or mismatched tokens", () => {
    const sessionId = "session_test_123";
    const routeId = "1";
    const validToken = signDriverToken(sessionId, routeId);
    const expiredToken = signDriverToken(sessionId, routeId, -1000);

    expect(verifyDriverToken(sessionId, routeId, expiredToken)).toBe(false);
    expect(verifyDriverToken(sessionId, "2", validToken)).toBe(false);
    expect(verifyDriverToken("session_other", routeId, validToken)).toBe(false);
    expect(
      verifyDriverToken(
        sessionId,
        routeId,
        `${Date.now() + 60000}.0000000000000000000000000000000000000000000000000000000000000000`
      )
    ).toBe(false);
    expect(verifyDriverToken(sessionId, routeId, "invalid-token")).toBe(false);
  });

  it("compares driver PINs in constant time", () => {
    expect(verifyDriverPin("4829", "4829")).toBe(true);
    expect(verifyDriverPin("4829", "1234")).toBe(false);
    expect(verifyDriverPin("", "4829")).toBe(false);
    expect(verifyDriverPin("4829", "")).toBe(false);
  });
});

describe("Image Magic-Byte Validation & XSS Prevention", () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  it("detects valid PNG and JPEG magic bytes", () => {
    expect(detectImageType(pngHeader)).toBe("image/png");
    expect(detectImageType(jpegHeader)).toBe("image/jpeg");
  });

  it("blocks SVG data URIs and MIME-spoofed payloads", () => {
    const svgBase64 = Buffer.from('<svg onload="alert(1)"></svg>').toString("base64");
    expect(parseDataUriImage(`data:image/svg+xml;base64,${svgBase64}`, 10240)).toBeNull();

    // Claiming PNG while supplying JPEG bytes must fail
    const spoofed = `data:image/png;base64,${jpegHeader.toString("base64")}`;
    expect(parseDataUriImage(spoofed, 10240)).toBeNull();

    // Valid PNG data URI succeeds
    const validPng = `data:image/png;base64,${pngHeader.toString("base64")}`;
    const parsed = parseDataUriImage(validPng, 10240);
    expect(parsed?.contentType).toBe("image/png");
  });

  it("enforces maximum byte limits on raw image buffers", () => {
    expect(validateImageBuffer(pngHeader, 4)).toBeNull();
    expect(validateImageBuffer(pngHeader, 1024)?.contentType).toBe("image/png");
  });
});

describe("CGPA & Timezone Utilities", () => {
  it("computes exact course-weighted CGPA without intermediate rounding drift and includes 0.00 semesters", () => {
    // Sem 1: 3 x 3cr (A-, A-, B+) => 32.1 / 9 = 3.5666... (rounds to 3.57 per semester)
    // Sem 2: 1 x 3cr (F = 0.00)   => 0.0 / 3  = 0.00
    // Exact CGPA across all 12 credits = 32.1 / 12 = 2.675 -> 2.68
    const semesters = [
      {
        courses: [
          { credits: 3, gradePoint: getGradePoint("A-") },
          { credits: 3, gradePoint: getGradePoint("A-") },
          { credits: 3, gradePoint: getGradePoint("B+") },
        ],
      },
      {
        courses: [{ credits: 3, gradePoint: getGradePoint("F") }],
      },
    ];

    expect(calculateGPA(semesters[0].courses)).toBe(3.57);
    expect(calculateGPA(semesters[1].courses)).toBe(0);
    expect(calculateExactCGPA(semesters)).toBe(2.68);
  });

  it("evaluates campus wall-clock time in Asia/Dhaka (UTC+6)", () => {
    // 2026-12-03T20:30:00Z is Friday 2026-12-04 02:30 AM in Dhaka (UTC+6)
    const utcInstant = new Date("2026-12-03T20:30:00.000Z");
    const dhaka = getDhakaNow(utcInstant);
    expect(dhaka.dayOfWeek).toBe(5); // Friday
    expect(dhaka.timeStr).toBe("02:30");
  });
});

describe("Persistent Rate Limiter", () => {
  it("permits requests within limits and blocks when threshold exceeded", async () => {
    const queryRaw = prisma.$queryRaw as unknown as ReturnType<typeof vi.fn>;
    queryRaw
      .mockResolvedValueOnce([{ count: 1, resetInSeconds: 10 }])
      .mockResolvedValueOnce([{ count: 2, resetInSeconds: 9 }])
      .mockResolvedValueOnce([{ count: 3, resetInSeconds: 8 }])
      .mockResolvedValueOnce([{ count: 4, resetInSeconds: 7 }]);
    const testId = `test-user-${Date.now()}`;
    const options = { maxRequests: 3, windowSeconds: 10 };

    expect((await checkPersistentRateLimit(testId, options)).success).toBe(true);
    expect((await checkPersistentRateLimit(testId, options)).success).toBe(true);
    expect((await checkPersistentRateLimit(testId, options)).success).toBe(true);

    const req4 = await checkPersistentRateLimit(testId, options);
    expect(req4.success).toBe(false);
    expect(req4.remaining).toBe(0);
    expect(req4.resetInSeconds).toBeGreaterThan(0);
  });
});
