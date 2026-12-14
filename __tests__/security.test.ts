import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
vi.mock("@/lib/prisma", () => ({
  default: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));
import { signDriverToken, verifyDriverToken } from "@/lib/driver-auth";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import prisma from "@/lib/prisma";
import {
  detectImageType,
  parseDataUriImage,
  validateImageBuffer,
  stripImageMetadata,
} from "@/lib/image";
import {
  getGradePoint,
  calculateGPA,
  calculateExactCGPA,
  calculateEarnedCredits,
  resolveSiteUrl,
} from "@/lib/constants";
import { getDhakaNow, getDhakaIsoDate } from "@/lib/timezone";
import { extractGeminiCandidateText, getGeminiModel } from "@/lib/gemini-helpers";
import { hasUnsupportedPdfChars } from "@/lib/pdf-export";

describe("Driver HMAC Authentication", () => {
  const prevSecret = process.env.DRIVER_TOKEN_SECRET;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z"));
    process.env.DRIVER_TOKEN_SECRET = "unit-test-driver-secret-32-chars-min";
  });

  afterEach(() => {
    vi.useRealTimers();
    if (prevSecret === undefined) delete process.env.DRIVER_TOKEN_SECRET;
    else process.env.DRIVER_TOKEN_SECRET = prevSecret;
  });

  it("generates an expiring HMAC token bound to session, route, and driverId", () => {
    const sessionId = "session_test_123";
    const routeId = "1";
    const driverId = "user_driver_1";
    const token = signDriverToken(sessionId, routeId, undefined, driverId);

    expect(token).toMatch(/^\d+\.[0-9a-f]{64}$/);
    expect(verifyDriverToken(sessionId, routeId, token, driverId)).toBe(true);
    expect(verifyDriverToken(sessionId, routeId, token, "user_driver_other")).toBe(false);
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
});

describe("Image Magic-Byte Validation, EXIF Stripping & XSS Prevention", () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const gif89a = Buffer.from("GIF89a\x01\x00", "ascii");
  const badGif = Buffer.from("GIF99x\x01\x00", "ascii");

  it("detects valid PNG, JPEG, and 6-byte GIF87a/GIF89a headers", () => {
    expect(detectImageType(pngHeader)).toBe("image/png");
    expect(detectImageType(jpegHeader)).toBe("image/jpeg");
    expect(detectImageType(gif89a)).toBe("image/gif");
    expect(detectImageType(badGif)).toBeNull();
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

  it("strips APP1 EXIF metadata segments from JPEG images", () => {
    // SOI + APP1 (len=8: 2 bytes len + "Exif\0\0") + SOS + payload + EOI
    const exifPayload = Buffer.from("Exif\0\0", "ascii");
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, exifPayload.length + 2]), exifPayload]);
    const sos = Buffer.from([0xff, 0xda, 0x00, 0x02, 0xaa, 0xbb, 0xff, 0xd9]);
    const jpegWithExif = Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sos]);

    const stripped = stripImageMetadata(jpegWithExif, "image/jpeg");
    expect(stripped.includes(Buffer.from("Exif"))).toBe(false);
    expect(stripped[0]).toBe(0xff);
    expect(stripped[1]).toBe(0xd8);
    expect(stripped.subarray(2).equals(sos)).toBe(true);
  });

  it("enforces maximum byte limits on raw image buffers", () => {
    expect(validateImageBuffer(pngHeader, 4)).toBeNull();
    expect(validateImageBuffer(pngHeader, 1024)?.contentType).toBe("image/png");
  });
});

describe("SEU Official UGC CGPA & Timezone Utilities", () => {
  it("uses Southeast University official UGC grade points", () => {
    expect(getGradePoint("A+")).toBe(4.0);
    expect(getGradePoint("A")).toBe(3.75);
    expect(getGradePoint("A-")).toBe(3.5);
    expect(getGradePoint("B+")).toBe(3.25);
    expect(getGradePoint("B")).toBe(3.0);
    expect(getGradePoint("B-")).toBe(2.75);
    expect(getGradePoint("C+")).toBe(2.5);
    expect(getGradePoint("C")).toBe(2.25);
    expect(getGradePoint("D")).toBe(2.0);
    expect(getGradePoint("F")).toBe(0.0);
  });

  it("computes exact course-weighted CGPA, handles retakes, and excludes F/W from earned credits", () => {
    // Sem 1: CSE101 (A- = 3.50), CSE102 (A- = 3.50), CSE103 (B+ = 3.25) -> 30.75 / 9 = 3.4167 -> 3.42
    // Sem 2: CSE104 (F = 0.00), CSE105 (W = excluded) -> GPA 0.00
    // Exact CGPA across 12 GPA credits = 30.75 / 12 = 2.5625 -> 2.56
    const semesters = [
      {
        courses: [
          { courseName: "CSE101", credits: 3, grade: "A-", gradePoint: getGradePoint("A-") },
          { courseName: "CSE102", credits: 3, grade: "A-", gradePoint: getGradePoint("A-") },
          { courseName: "CSE103", credits: 3, grade: "B+", gradePoint: getGradePoint("B+") },
        ],
      },
      {
        courses: [
          { courseName: "CSE104", credits: 3, grade: "F", gradePoint: getGradePoint("F") },
          { courseName: "CSE105", credits: 3, grade: "W", gradePoint: 0 },
        ],
      },
    ];

    expect(calculateGPA(semesters[0].courses)).toBe(3.42);
    expect(calculateGPA(semesters[1].courses)).toBe(0);
    expect(calculateExactCGPA(semesters)).toBe(2.56);
    expect(calculateEarnedCredits(semesters)).toBe(9);

    // Retaking CSE104 and earning A (3.75) supersedes the prior F attempt
    const withRetake = [
      ...semesters,
      {
        courses: [
          { courseName: "CSE 104 - Retake", credits: 3, grade: "A", gradePoint: getGradePoint("A") },
        ],
      },
    ];
    // Effective credits: 12 (not 15), weighted sum = 30.75 + 11.25 = 42.00 -> CGPA = 3.50
    expect(calculateExactCGPA(withRetake)).toBe(3.5);
    expect(calculateEarnedCredits(withRetake)).toBe(12);
  });

  it("evaluates campus wall-clock time in Asia/Dhaka (UTC+6)", () => {
    // 2026-12-03T20:30:00Z is Friday 2026-12-04 02:30 AM in Dhaka (UTC+6)
    const utcInstant = new Date("2026-12-03T20:30:00.000Z");
    const dhaka = getDhakaNow(utcInstant);
    expect(dhaka.dayOfWeek).toBe(5); // Friday
    expect(dhaka.timeStr).toBe("02:30");
  });
});

describe("Persistent Rate Limiter & Client IP Resolution", () => {
  it("permits requests within limits, blocks when exceeded, and fails closed on DB error", async () => {
    const queryRaw = prisma.$queryRaw as unknown as ReturnType<typeof vi.fn>;
    queryRaw
      .mockResolvedValueOnce([{ count: 1, resetInSeconds: 10 }])
      .mockResolvedValueOnce([{ count: 2, resetInSeconds: 9 }])
      .mockResolvedValueOnce([{ count: 3, resetInSeconds: 8 }])
      .mockResolvedValueOnce([{ count: 4, resetInSeconds: 7 }])
      .mockRejectedValueOnce(new Error("DB connection dropped"));

    const options = { maxRequests: 3, windowSeconds: 10 };

    expect((await checkPersistentRateLimit("test-user-1", options)).success).toBe(true);
    expect((await checkPersistentRateLimit("test-user-1", options)).success).toBe(true);
    expect((await checkPersistentRateLimit("test-user-1", options)).success).toBe(true);

    const req4 = await checkPersistentRateLimit("test-user-1", options);
    expect(req4.success).toBe(false);
    expect(req4.remaining).toBe(0);
    expect(req4.resetInSeconds).toBeGreaterThan(0);

    // DB outage must fail closed
    const failedClosed = await checkPersistentRateLimit("test-user-1", options);
    expect(failedClosed.success).toBe(false);
  });

  it("resolves client IP safely on Vercel and self-hosted deploys without implicit x-real-ip spoofing", () => {
    const h = new Headers({
      "x-vercel-forwarded-for": "1.2.3.4, 5.6.7.8",
      "x-forwarded-for": "10.0.0.1, 203.0.113.42",
      "cf-connecting-ip": "8.8.8.8",
      "x-real-ip": "9.9.9.9",
    });

    const prevVercel = process.env.VERCEL;
    const prevCf = process.env.TRUST_CLOUDFLARE;
    const prevProxyHeader = process.env.TRUST_PROXY_IP_HEADER;

    process.env.VERCEL = "1";
    expect(resolveClientIp(h)).toBe("5.6.7.8");

    delete process.env.VERCEL;
    delete process.env.TRUST_CLOUDFLARE;
    delete process.env.TRUST_PROXY_IP_HEADER;
    // Without TRUST_PROXY_IP_HEADER, spoofable x-real-ip is ignored in favor of rightmost x-forwarded-for
    expect(resolveClientIp(h)).toBe("203.0.113.42");

    process.env.TRUST_PROXY_IP_HEADER = "x-real-ip";
    expect(resolveClientIp(h)).toBe("9.9.9.9");

    delete process.env.TRUST_PROXY_IP_HEADER;
    process.env.TRUST_CLOUDFLARE = "1";
    expect(resolveClientIp(h)).toBe("8.8.8.8");

    if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
    else delete process.env.VERCEL;
    if (prevCf !== undefined) process.env.TRUST_CLOUDFLARE = prevCf;
    else delete process.env.TRUST_CLOUDFLARE;
    if (prevProxyHeader !== undefined) process.env.TRUST_PROXY_IP_HEADER = prevProxyHeader;
    else delete process.env.TRUST_PROXY_IP_HEADER;
  });

  it("extracts Gemini candidate text while skipping thinking parts and trims GEMINI_MODEL", () => {
    const prevModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_MODEL = "  gemini-3.5-flash-lite \n ";
    expect(getGeminiModel()).toBe("gemini-3.5-flash-lite");
    if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
    else delete process.env.GEMINI_MODEL;

    const payload = {
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "Internal reasoning chain..." },
              { text: '{"exams":[' },
              { text: "]}" },
            ],
          },
        },
      ],
    };
    expect(extractGeminiCandidateText(payload)).toBe('{"exams":[]}');
    expect(hasUnsupportedPdfChars(["Southeast University — CSE"])).toBe(false);
    expect(hasUnsupportedPdfChars(["সাউথইস্ট বিশ্ববিদ্যালয়"])).toBe(true);
    expect(getDhakaIsoDate(new Date("2026-12-03T20:30:00.000Z"))).toBe("2026-12-04");
  });

  it("safely validates NEXT_PUBLIC_SITE_URL and falls back on malformed or non-HTTP values", () => {
    expect(resolveSiteUrl(undefined)).toBe("https://seu-companion.vercel.app");
    expect(resolveSiteUrl("")).toBe("https://seu-companion.vercel.app");
    expect(resolveSiteUrl("https://seucompanion.com/")).toBe("https://seucompanion.com");
    expect(resolveSiteUrl("https://seucompanion.com/extra/path")).toBe("https://seucompanion.com");
    expect(resolveSiteUrl("seucompanion.com")).toBe("https://seu-companion.vercel.app");
    expect(resolveSiteUrl("javascript:alert(1)")).toBe("https://seu-companion.vercel.app");
  });
});
