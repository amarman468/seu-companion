import { describe, it, expect, vi, beforeEach } from "vitest";

const mockAuth = vi.fn();
const mockUserFindUnique = vi.fn();
const mockGetLiveAppSettings = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/auth", () => ({
  auth: (...args: unknown[]) => mockAuth(...args),
}));

vi.mock("@/lib/site-config", () => ({
  getLiveAppSettings: (...args: unknown[]) => mockGetLiveAppSettings(...args),
  getLiveMembershipConfig: vi.fn().mockResolvedValue({
    semesterDurationDays: 120,
    semesterPriceBdt: 99,
    lifetimePriceBdt: 399,
    bkashNumber: "01608340628",
    nagadNumber: "01608340628",
    supportWhatsapp: "",
  }),
  isFeatureEnabledForRole: vi.fn().mockResolvedValue(true),
  assertPageWritable: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
      update: vi.fn(),
      delete: vi.fn(),
    },
    adminAuditLog: {
      create: vi.fn(),
    },
  },
}));

import { requireStudentOrAdmin, requireAuthenticatedUser } from "@/lib/auth-guards";
import {
  mergeUiConfig,
  safeLinkSchema,
  uiConfigSchema,
  MANAGED_PAGE_PATH_SET,
} from "@/lib/site-config-types";
import { parseBulkExamText } from "@/lib/exam-utils";
import { calculateEarnedCredits, calculateExactCGPA } from "@/lib/constants";
import { stripImageMetadata } from "@/lib/image";
import { adminResetUserPassword, deleteAdminUser } from "@/app/dashboard/admin/actions/users-and-ops";

const ADMIN_ID = "clx1000000000000000000001";
const PEER_ADMIN_ID = "clx1000000000000000000002";
const STUDENT_ID = "clx1000000000000000000003";

describe("2026 Audit Hardening Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLiveAppSettings.mockResolvedValue({
      maintenanceMode: false,
      maintenanceMessage: "Scheduled maintenance in progress.",
      features: {
        aiAssistant: true,
        busLiveTracking: true,
        campusMart: true,
        questionBank: true,
        forum: true,
        unichat: true,
        payments: true,
        registrations: true,
      },
    });
  });

  describe("Auth Guards — Maintenance Mode, Ban, Paywall (HIGH-05)", () => {
    it("blocks non-ADMIN users with 503 during maintenanceMode while allowing ADMIN", async () => {
      mockGetLiveAppSettings.mockResolvedValue({
        maintenanceMode: true,
        maintenanceMessage: "Upgrading SEU Companion database.",
      });
      mockAuth.mockResolvedValueOnce({ user: { id: STUDENT_ID } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: STUDENT_ID,
        role: "STUDENT",
        isBanned: false,
        name: "Student",
        email: "2021110000123@seu.edu.bd",
        membershipStatus: "ACTIVE",
        membershipExpiresAt: null,
      });

      const studentRes = await requireStudentOrAdmin();
      expect(studentRes.ok).toBe(false);
      if (!studentRes.ok) {
        expect(studentRes.status).toBe(503);
        expect(studentRes.error).toContain("Upgrading SEU Companion");
      }

      mockAuth.mockResolvedValueOnce({ user: { id: ADMIN_ID } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: ADMIN_ID,
        role: "ADMIN",
        isBanned: false,
        name: "Admin",
        email: "admin@seu.edu.bd",
        membershipStatus: "ACTIVE",
        membershipExpiresAt: null,
      });

      const adminRes = await requireStudentOrAdmin();
      expect(adminRes.ok).toBe(true);
    });

    it("returns 403 for banned accounts and 402 for unpaid students", async () => {
      mockAuth.mockResolvedValueOnce({ user: { id: STUDENT_ID } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: STUDENT_ID,
        role: "STUDENT",
        isBanned: true,
        name: "Banned Student",
        email: "2021110000124@seu.edu.bd",
        membershipStatus: "ACTIVE",
        membershipExpiresAt: null,
      });
      const bannedRes = await requireAuthenticatedUser();
      expect(bannedRes.ok).toBe(false);
      if (!bannedRes.ok) expect(bannedRes.status).toBe(403);

      mockAuth.mockResolvedValueOnce({ user: { id: STUDENT_ID } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: STUDENT_ID,
        role: "STUDENT",
        isBanned: false,
        name: "Unpaid Student",
        email: "2021110000125@seu.edu.bd",
        membershipStatus: "UNPAID",
        membershipExpiresAt: null,
      });
      const unpaidRes = await requireStudentOrAdmin();
      expect(unpaidRes.ok).toBe(false);
      if (!unpaidRes.ok) expect(unpaidRes.status).toBe(402);

      // Non-id@seu.edu.bd student account is rejected with 403 even if ACTIVE
      mockAuth.mockResolvedValueOnce({ user: { id: STUDENT_ID } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: STUDENT_ID,
        role: "STUDENT",
        isBanned: false,
        name: "Personal Gmail Student",
        email: "personal@gmail.com",
        membershipStatus: "ACTIVE",
        membershipExpiresAt: null,
      });
      const nonSeuRes = await requireStudentOrAdmin();
      expect(nonSeuRes.ok).toBe(false);
      if (!nonSeuRes.ok) expect(nonSeuRes.status).toBe(403);
    });
  });

  describe("Peer-Admin Protection & Admin RBAC (CRIT-02)", () => {
    it("blocks resetting a peer ADMIN password and deleting a peer ADMIN account", async () => {
      mockAuth.mockResolvedValue({ user: { id: ADMIN_ID, role: "ADMIN" } });
      mockUserFindUnique
        .mockResolvedValueOnce({ id: ADMIN_ID, role: "ADMIN", isBanned: false })
        .mockResolvedValueOnce({
          id: PEER_ADMIN_ID,
          role: "ADMIN",
          email: "peer@seu.edu.bd",
          name: "Peer Admin",
        });

      const resetRes = await adminResetUserPassword(PEER_ADMIN_ID, "NewStrongPass123!");
      expect(resetRes.success).toBe(false);
      expect(resetRes.error).toMatch(/peer admin|another admin|cannot/i);

      mockUserFindUnique
        .mockResolvedValueOnce({ id: ADMIN_ID, role: "ADMIN", isBanned: false })
        .mockResolvedValueOnce({
          id: PEER_ADMIN_ID,
          role: "ADMIN",
          email: "peer@seu.edu.bd",
          name: "Peer Admin",
          image: null,
          questionPapers: [],
        });

      const deleteRes = await deleteAdminUser(PEER_ADMIN_ID);
      expect(deleteRes.success).toBe(false);
      expect(deleteRes.error).toMatch(/admin|cannot/i);
    });

    it("rejects non-admin callers on admin user operations", async () => {
      mockAuth.mockResolvedValue({ user: { id: STUDENT_ID, role: "STUDENT" } });
      mockUserFindUnique.mockResolvedValueOnce({
        id: STUDENT_ID,
        role: "STUDENT",
        email: "2021110000123@seu.edu.bd",
        isBanned: false,
      });

      const res = await adminResetUserPassword(PEER_ADMIN_ID, "NewStrongPass123!");
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/unauthorized|forbidden|admin/i);
    });
  });

  describe("UI Config & Safe Link Validation (MED-01, MED-11)", () => {
    it("rejects protocol-relative //evil.com and javascript: URLs while allowing relative and https:// links", () => {
      expect(safeLinkSchema.safeParse("//evil.com/phish").success).toBe(false);
      expect(safeLinkSchema.safeParse("javascript:alert(1)").success).toBe(false);
      expect(safeLinkSchema.safeParse("http://insecure.example").success).toBe(false);
      expect(safeLinkSchema.safeParse("/tools/cgpa").success).toBe(true);
      expect(safeLinkSchema.safeParse("https://seu.edu.bd/").success).toBe(true);
      expect(safeLinkSchema.safeParse("").success).toBe(true);
    });

    it("caps pageOverrides size and exposes MANAGED_PAGE_PATH_SET", () => {
      expect(MANAGED_PAGE_PATH_SET.has("/dashboard/chat")).toBe(true);
      expect(MANAGED_PAGE_PATH_SET.has("/dashboard/forum")).toBe(true);

      const tooMany: Record<string, { isReadOnly: boolean }> = {};
      for (let i = 0; i < 65; i++) {
        tooMany[`/fake/route/${i}`] = { isReadOnly: true };
      }
      const parsed = uiConfigSchema.safeParse({ pageOverrides: tooMany });
      expect(parsed.success).toBe(false);

      const merged = mergeUiConfig({ pageOverrides: tooMany });
      expect(Object.keys(merged.pageOverrides).length).toBe(0);
    });
  });

  describe("Exam Bulk Parser & CGPA Satisfactory Credits (HIGH-16, MED-26)", () => {
    it("does not misparse 'Dec 18' as course code DEC18 and classifies 'Lab Mid' as Lab Exam", () => {
      const parsed = parseBulkExamText(
        "Dec 18 2026 09:00-11:00 CSE346 Lab Mid Algorithm Lab Room 804\nSlot-15 14.12.2026 14:30 16:00 CSE443.2 Computer Graphics"
      );
      expect(parsed).toHaveLength(2);
      expect(parsed[0].courseCode).toBe("CSE346");
      expect(parsed[0].examType).toBe("Lab Exam");
      expect(parsed[0].date).toBe("2026-12-18");

      expect(parsed[1].courseCode).toBe("CSE443");
      expect(parsed[1].date).toBe("2026-12-14");
    });

    it("counts 'S' (Satisfactory) grade toward total earned credits without distorting GPA", () => {
      const semesters = [
        {
          courses: [
            { courseName: "CSE261", credits: 3, grade: "A+", gradePoint: 4.0 },
            { courseName: "ENG001", credits: 1.5, grade: "S", gradePoint: 0 },
          ],
        },
      ];
      expect(calculateExactCGPA(semesters)).toBe(4.0);
      expect(calculateEarnedCredits(semesters)).toBe(4.5);
    });
  });

  describe("PNG Metadata Stripping (MED-04)", () => {
    it("strips tEXt metadata chunks from PNG buffers while keeping valid PNG chunks intact", () => {
      // Minimal valid PNG: signature + IHDR + tEXt("Comment\0secret-exif") + IDAT + IEND
      const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const makeChunk = (type: string, data: Buffer) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length, 0);
        const typeBuf = Buffer.from(type, "ascii");
        const crc = Buffer.alloc(4); // synthetic CRC placeholder for parser chunk-splitting test
        return Buffer.concat([len, typeBuf, data, crc]);
      };
      const ihdr = makeChunk("IHDR", Buffer.alloc(13));
      const text = makeChunk("tEXt", Buffer.from("Author\0SecretGPSCoordinates", "ascii"));
      const idat = makeChunk("IDAT", Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]));
      const iend = makeChunk("IEND", Buffer.alloc(0));
      const pngWithMeta = Buffer.concat([sig, ihdr, text, idat, iend]);

      const stripped = stripImageMetadata(pngWithMeta, "image/png");
      expect(stripped.subarray(0, 8).equals(sig)).toBe(true);
      expect(stripped.includes(Buffer.from("SecretGPSCoordinates", "ascii"))).toBe(false);
      expect(stripped.includes(Buffer.from("IHDR", "ascii"))).toBe(true);
      expect(stripped.includes(Buffer.from("IDAT", "ascii"))).toBe(true);
      expect(stripped.includes(Buffer.from("IEND", "ascii"))).toBe(true);
    });
  });
});
