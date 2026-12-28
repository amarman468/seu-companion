import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  baseLinkAccount: vi.fn(),
  persistOfficialSeuSnapshots: vi.fn(),
  readDbSnapshot: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("next-auth", () => {
  class CredentialsSignin extends Error {
    code = "credentials";
  }
  const NextAuth = vi.fn(() => ({
    handlers: { GET: vi.fn(), POST: vi.fn() },
    auth: vi.fn(),
  }));
  return { default: NextAuth, CredentialsSignin };
});

vi.mock("next-auth/providers/google", () => ({
  default: vi.fn((cfg: unknown) => ({ id: "google", ...((cfg as object) || {}) })),
}));

vi.mock("next-auth/providers/credentials", () => ({
  default: vi.fn((cfg: unknown) => ({ id: "credentials", ...((cfg as object) || {}) })),
}));

vi.mock("@auth/prisma-adapter", () => ({
  PrismaAdapter: vi.fn(() => ({
    linkAccount: (...args: unknown[]) => mocks.baseLinkAccount(...args),
  })),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: (...args: unknown[]) => mocks.userFindUnique(...args),
    },
    seuSyncSnapshot: {
      findUnique: (...args: unknown[]) => mocks.readDbSnapshot(...args),
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock("@/lib/seu-live-sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seu-live-sync")>();
  return {
    ...actual,
    persistOfficialSeuSnapshots: (...args: unknown[]) =>
      mocks.persistOfficialSeuSnapshots(...args),
  };
});

import { createSeuPrismaAdapter } from "@/auth";
import { getSafeCallbackUrl } from "@/lib/role-access";
import { resolveClientIp } from "@/lib/rate-limit";
import { stripImageMetadata } from "@/lib/image";
import { calculateEarnedCredits } from "@/lib/constants";
import { parseSEUData } from "@/lib/routine-parser";
import { canSafelyUpgradeInitials } from "@/lib/course-faculty-utils";
import {
  mergeAppSettings,
  membershipConfigSchema,
  uiConfigSchema,
  DEFAULT_UI_CONFIG,
} from "@/lib/site-config-types";
import { POST as cronSyncPost } from "@/app/api/cron/sync-seu/route";

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

function buildMinimalGifWithCommentAndNetscape(): Buffer {
  // Minimal GIF89a (1x1, no GCT) + NETSCAPE2.0 loop ext + Comment ext + XMP ext + 1x1 Image + Trailer
  const header = Buffer.from("GIF89a", "ascii");
  const lsd = Buffer.from([0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00]); // 1x1, no GCT
  const netscapeExt = Buffer.concat([
    Buffer.from([0x21, 0xff, 0x0b]),
    Buffer.from("NETSCAPE2.0", "ascii"),
    Buffer.from([0x03, 0x01, 0x00, 0x00, 0x00]),
  ]);
  const commentText = Buffer.from("SECRET_GPS_METADATA_COMMENT", "ascii");
  const commentExt = Buffer.concat([
    Buffer.from([0x21, 0xfe, commentText.length]),
    commentText,
    Buffer.from([0x00]),
  ]);
  const xmpPayload = Buffer.from("EXIF_SECRET_XMP", "ascii");
  const xmpExt = Buffer.concat([
    Buffer.from([0x21, 0xff, 0x0b]),
    Buffer.from("XMP DataXMP", "ascii"),
    Buffer.from([xmpPayload.length]),
    xmpPayload,
    Buffer.from([0x00]),
  ]);
  const imageBlock = Buffer.from([
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, // descriptor
    0x02, 0x02, 0x4c, 0x01, 0x00, // LZW data
  ]);
  const trailer = Buffer.from([0x3b]);
  return Buffer.concat([header, lsd, netscapeExt, commentExt, xmpExt, imageBlock, trailer]);
}

describe("2026-12 Full Audit Remediation Regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.baseLinkAccount.mockResolvedValue(undefined);
  });

  describe("1. Active-Session OAuth Cross-Account Linking Defense", () => {
    it("blocks linking any Google OAuth account onto an ADMIN or DRIVER user", async () => {
      const adapter = createSeuPrismaAdapter();

      for (const role of ["ADMIN", "DRIVER"] as const) {
        mocks.userFindUnique.mockResolvedValueOnce({
          id: "usr_priv",
          role,
          email: "admin@seu.edu.bd",
          isBanned: false,
          accounts: [],
        });

        await expect(
          adapter.linkAccount!({
            userId: "usr_priv",
            type: "oidc",
            provider: "google",
            providerAccountId: "g-new-student",
            id_token: makeFakeJwt({ email: "2024110000123@seu.edu.bd" }),
          })
        ).rejects.toThrow("OAUTH_ACCOUNT_LINK_DENIED");
      }
      expect(mocks.baseLinkAccount).not.toHaveBeenCalled();
    });

    it("blocks linking a second Google account or mismatched id_token email onto a STUDENT", async () => {
      const adapter = createSeuPrismaAdapter();

      // Case A: student already has a different Google account linked (pass sharing)
      mocks.userFindUnique.mockResolvedValueOnce({
        id: "usr_stu_1",
        role: "STUDENT",
        email: "2021110000123@seu.edu.bd",
        isBanned: false,
        accounts: [{ providerAccountId: "g-original" }],
      });

      await expect(
        adapter.linkAccount!({
          userId: "usr_stu_1",
          type: "oidc",
          provider: "google",
          providerAccountId: "g-friend",
          id_token: makeFakeJwt({ email: "2021110000123@seu.edu.bd" }),
        })
      ).rejects.toThrow("OAUTH_ACCOUNT_LINK_DENIED");

      // Case B: id_token belongs to a different student than targetUser.email
      mocks.userFindUnique.mockResolvedValueOnce({
        id: "usr_stu_1",
        role: "STUDENT",
        email: "2021110000123@seu.edu.bd",
        isBanned: false,
        accounts: [],
      });

      await expect(
        adapter.linkAccount!({
          userId: "usr_stu_1",
          type: "oidc",
          provider: "google",
          providerAccountId: "g-student-b",
          id_token: makeFakeJwt({ email: "2024110000999@seu.edu.bd" }),
        })
      ).rejects.toThrow("OAUTH_ACCOUNT_LINK_DENIED");

      expect(mocks.baseLinkAccount).not.toHaveBeenCalled();
    });

    it("allows linking a matching verified SEU student Google account to an unlinked STUDENT", async () => {
      const adapter = createSeuPrismaAdapter();
      mocks.userFindUnique.mockResolvedValueOnce({
        id: "usr_stu_1",
        role: "STUDENT",
        email: "2021110000123@seu.edu.bd",
        isBanned: false,
        accounts: [],
      });

      await adapter.linkAccount!({
        userId: "usr_stu_1",
        type: "oidc",
        provider: "google",
        providerAccountId: "g-stu-1",
        id_token: makeFakeJwt({ email: "2021110000123@seu.edu.bd" }),
      });
      expect(mocks.baseLinkAccount).toHaveBeenCalledTimes(1);
    });
  });

  describe("2. Open Redirect Dot-Segment Normalization Defense", () => {
    it("blocks /.//evil.com, /..//evil.com, and /a/..//evil.com while allowing safe relative routes", () => {
      expect(getSafeCallbackUrl("/.//evil.com")).toBeNull();
      expect(getSafeCallbackUrl("/..//evil.com")).toBeNull();
      expect(getSafeCallbackUrl("/a/..//evil.com")).toBeNull();
      expect(getSafeCallbackUrl("//evil.com")).toBeNull();
      expect(getSafeCallbackUrl("/\\evil.com")).toBeNull();
      expect(getSafeCallbackUrl("/dashboard/to-let?tab=wanted")).toBe(
        "/dashboard/to-let?tab=wanted"
      );
    });
  });

  describe("3. IPv6 /64 Rate-Limit Normalization", () => {
    it("collapses rotating /128 host bits into the same /64 prefix and unwraps IPv4-mapped IPv6", () => {
      const prevVercel = process.env.VERCEL;
      process.env.VERCEL = "1";
      try {
        const ip1 = resolveClientIp(
          new Headers({ "x-vercel-forwarded-for": "2001:db8:abcd:0012::1" })
        );
        const ip2 = resolveClientIp(
          new Headers({ "x-vercel-forwarded-for": "2001:0db8:ABCD:12:dead:beef:cafe:9999" })
        );
        expect(ip1).toBe("2001:db8:abcd:12::/64");
        expect(ip2).toBe("2001:db8:abcd:12::/64");

        const mapped = resolveClientIp(
          new Headers({ "x-vercel-forwarded-for": "::ffff:203.0.113.5" })
        );
        expect(mapped).toBe("203.0.113.5");
      } finally {
        if (prevVercel === undefined) delete process.env.VERCEL;
        else process.env.VERCEL = prevVercel;
      }
    });
  });

  describe("4. GIF Metadata Stripping", () => {
    it("removes GIF Comment and XMP Application Extensions while preserving NETSCAPE2.0 and trailer", () => {
      const raw = buildMinimalGifWithCommentAndNetscape();
      const cleaned = stripImageMetadata(raw, "image/gif");

      expect(cleaned.toString("ascii")).toContain("GIF89a");
      expect(cleaned.toString("ascii")).toContain("NETSCAPE2.0");
      expect(cleaned.toString("ascii")).not.toContain("SECRET_GPS_METADATA_COMMENT");
      expect(cleaned.toString("ascii")).not.toContain("EXIF_SECRET_XMP");
      expect(cleaned[cleaned.length - 1]).toBe(0x3b);
    });
  });

  describe("5. Academic Calculations, Evening PM Parser & Faculty Initials Guard", () => {
    it("counts passing 'S' course credits even when an earlier 'F' attempt exists", () => {
      const earned = calculateEarnedCredits([
        {
          courses: [
            { courseName: "CSE101", credits: 3, grade: "F", gradePoint: 0 },
            { courseName: "CSE102", credits: 3, grade: "A", gradePoint: 3.75 },
          ],
        },
        {
          courses: [{ courseName: "CSE101", credits: 3, grade: "S", gradePoint: 0 }],
        },
      ]);
      expect(earned).toBe(6);
    });

    it("propagates shared trailing PM onto unqualified evening start time (08:00 ~ 09:20 PM)", () => {
      const parsed = parseSEUData("CSE401.1 [AI] Ashraful Islam FRI # 08:00 ~ 09:20 PM @ SEU401");
      expect(parsed).toHaveLength(1);
      expect(parsed[0].sections).toHaveLength(1);
      expect(parsed[0].sections[0].slots).toHaveLength(1);
      expect(parsed[0].sections[0].slots[0].startTime).toBe("20:00");
      expect(parsed[0].sections[0].slots[0].endTime).toBe("21:20");
    });

    it("prevents numeric or mismatched initials from overwriting official faculty initials", () => {
      expect(canSafelyUpgradeInitials("Dr. Ashraful Islam", "AI", "A999")).toBe(false);
      expect(canSafelyUpgradeInitials("Dr. Ashraful Islam", null, "ZZZ")).toBe(false);
      expect(canSafelyUpgradeInitials("Dr. Ashraful Islam", "AI", "AIS")).toBe(true);
    });
  });

  describe("6. SiteConfig & Design Studio Validation", () => {
    it("allows 13 pinned quick actions, rejects /\\evil.com links, and validates supportEmail", () => {
      const thirteen = Array.from({ length: 13 }, (_, i) => `qa-${i}`);
      const uiRes = uiConfigSchema.safeParse({
        ...DEFAULT_UI_CONFIG,
        dashboardHome: {
          ...DEFAULT_UI_CONFIG.dashboardHome,
          defaultQuickActionIds: thirteen,
        },
      });
      expect(uiRes.success).toBe(true);

      const merged = mergeAppSettings({
        banner: { enabled: true, message: "Hi", href: "/\\evil.com", variant: "info" },
      });
      expect(merged.banner.href).toBe("");

      expect(
        membershipConfigSchema.safeParse({
          semesterPriceBdt: 99,
          lifetimePriceBdt: 299,
          semesterDurationDays: 120,
          freeFirstSemesterEnabled: true,
          bkashNumber: "",
          bkashType: "Personal",
          nagadNumber: "",
          nagadType: "Personal",
          supportWhatsapp: "",
          supportEmail: "help@seu.edu.bd?subject=injected",
          activationNote: "",
        }).success
      ).toBe(false);
    });
  });

  describe("7. Cron Sync POST Override Protection & Calendar Date Validation", () => {
    it("passes respectAdminOverride: true and rejects impossible or reversed calendar dates", async () => {
      const prevSecret = process.env.CRON_SECRET;
      process.env.CRON_SECRET = "test-cron-secret-123456";
      try {
        // Impossible date (Feb 31)
        const badDateReq = new NextRequest("http://localhost/api/cron/sync-seu", {
          method: "POST",
          headers: { authorization: "Bearer test-cron-secret-123456" },
          body: JSON.stringify({
            calendar: {
              items: [
                {
                  id: "cal-1",
                  title: "Midterm",
                  dateLabel: "Feb 31",
                  isoDate: "2026-02-31",
                  isoEndDate: null,
                  semesterLabel: "Spring 2026",
                  semester: "Spring",
                  year: 2026,
                  system: "Bi-Semester",
                  category: "Exam",
                },
              ],
              syncedAt: "2026-02-01T00:00:00Z",
              isLive: true,
              sourceUrl: "https://seu.edu.bd/academic-calendar",
            },
          }),
        });
        const badDateRes = await cronSyncPost(badDateReq);
        expect(badDateRes.status).toBe(400);

        // Reversed range (isoEndDate < isoDate)
        const reversedReq = new NextRequest("http://localhost/api/cron/sync-seu", {
          method: "POST",
          headers: { authorization: "Bearer test-cron-secret-123456" },
          body: JSON.stringify({
            calendar: {
              items: [
                {
                  id: "cal-2",
                  title: "Finals",
                  dateLabel: "Mar 10-05",
                  isoDate: "2026-03-10",
                  isoEndDate: "2026-03-05",
                  semesterLabel: "Spring 2026",
                  semester: "Spring",
                  year: 2026,
                  system: "Bi-Semester",
                  category: "Exam",
                },
              ],
              syncedAt: "2026-02-01T00:00:00Z",
              isLive: true,
              sourceUrl: "https://seu.edu.bd/academic-calendar",
            },
          }),
        });
        const reversedRes = await cronSyncPost(reversedReq);
        expect(reversedRes.status).toBe(400);

        // Valid payload enforces respectAdminOverride: true
        mocks.persistOfficialSeuSnapshots.mockResolvedValueOnce({
          noticesSaved: true,
          calendarSaved: false,
          tuitionSaved: false,
        });
        mocks.readDbSnapshot.mockResolvedValue(null);

        const goodReq = new NextRequest("http://localhost/api/cron/sync-seu", {
          method: "POST",
          headers: { authorization: "Bearer test-cron-secret-123456" },
          body: JSON.stringify({
            notices: {
              items: [
                {
                  id: "n-1",
                  title: "Classes resume Sunday",
                  slug: "classes-resume-sunday",
                  category: "Notice",
                  publishedAt: "2026-03-01T00:00:00Z",
                  excerpt: "Regular classes resume Sunday.",
                  imageUrl: null,
                  url: "https://seu.edu.bd/notice-board/1",
                },
              ],
              syncedAt: "2026-03-01T00:00:00Z",
              isLive: true,
              sourceUrl: "https://seu.edu.bd/notice-board",
            },
          }),
        });
        const goodRes = await cronSyncPost(goodReq);
        expect(goodRes.status).toBe(200);
        expect(mocks.persistOfficialSeuSnapshots).toHaveBeenCalledWith(
          expect.any(Object),
          expect.objectContaining({ respectAdminOverride: true })
        );
      } finally {
        if (prevSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = prevSecret;
      }
    });
  });
});
