import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getLiveAppSettings: vi.fn(),
  getLiveMembershipConfig: vi.fn(),
  checkPersistentRateLimit: vi.fn(),
  userFindFirst: vi.fn(),
  userCreate: vi.fn(),
  departmentFindUnique: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("@/auth", () => ({
  isGoogleOAuthConfigured: false,
}));

vi.mock("@/lib/site-config", () => ({
  getLiveAppSettings: (...args: unknown[]) => mocks.getLiveAppSettings(...args),
  getLiveMembershipConfig: (...args: unknown[]) => mocks.getLiveMembershipConfig(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mocks.checkPersistentRateLimit(...args),
  resolveClientIp: vi.fn().mockReturnValue("127.0.0.1"),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: {
      findFirst: (...args: unknown[]) => mocks.userFindFirst(...args),
      create: (...args: unknown[]) => mocks.userCreate(...args),
    },
    department: {
      findUnique: (...args: unknown[]) => mocks.departmentFindUnique(...args),
    },
  },
}));

import {
  canRoleUseEmail,
  extractSeuStudentId,
  isSeuStudentEmail,
  SEU_STUDENT_EMAIL_ERROR,
} from "@/lib/seu-identity";
import { computeFreeFirstSemesterExpiry, hasActiveMembership } from "@/lib/membership";
import { mergeMembershipConfig } from "@/lib/site-config-types";
import { registerUser } from "@/app/register/actions";

function buildRegisterForm(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    name: "Md. Tanvir Ahmed",
    email: "2021110000123@seu.edu.bd",
    studentId: "2021110000123",
    department: "CSE",
    batch: "58",
    password: "StrongPassword123!",
    ...overrides,
  };
  for (const [k, v] of Object.entries(base)) {
    fd.set(k, v);
  }
  return fd;
}

describe("SEU Student Identity Policy (id@seu.edu.bd)", () => {
  it("accepts valid numeric id@seu.edu.bd emails and extracts student ID", () => {
    expect(isSeuStudentEmail("2021110000123@seu.edu.bd")).toBe(true);
    expect(extractSeuStudentId("  2024200000045@SEU.EDU.BD  ")).toBe("2024200000045");
    expect(isSeuStudentEmail("201800001@seu.edu.bd")).toBe(true);
    expect(isSeuStudentEmail("123456@seu.edu.bd")).toBe(true);
  });

  it("rejects non-SEU domains, non-numeric local parts, plus-aliases, and dot tricks", () => {
    const invalid = [
      "student@gmail.com",
      "2021110000123@gmail.com",
      "john.doe@seu.edu.bd",
      "admin@seu.edu.bd",
      "2021110000123+free2@seu.edu.bd",
      "2021.110000123@seu.edu.bd",
      "2021110000123@sub.seu.edu.bd",
      "2021110000123@seu.edu.bd.evil.com",
      "12345@seu.edu.bd",
      "12345678901234567@seu.edu.bd",
      "",
    ];
    for (const email of invalid) {
      expect(isSeuStudentEmail(email)).toBe(false);
      expect(extractSeuStudentId(email)).toBeNull();
    }
  });

  it("exempts ADMIN and DRIVER roles while strictly gating STUDENT accounts", () => {
    expect(canRoleUseEmail("ADMIN", "owner@gmail.com")).toBe(true);
    expect(canRoleUseEmail("ADMIN", "admin@seu.edu.bd")).toBe(true);
    expect(canRoleUseEmail("DRIVER", "driver1@seu.edu.bd")).toBe(true);
    expect(canRoleUseEmail("STUDENT", "owner@gmail.com")).toBe(false);
    expect(canRoleUseEmail("STUDENT", "john.doe@seu.edu.bd")).toBe(false);
    expect(canRoleUseEmail("STUDENT", "2021110000123@seu.edu.bd")).toBe(true);
  });
});

describe("Free 1st Semester Rule & Expiration", () => {
  it("grants exactly 1 semester free and expires automatically afterward", () => {
    const signupAt = new Date("2026-12-23T08:00:00Z");
    const expiry = computeFreeFirstSemesterExpiry(120, signupAt);

    expect(Math.round((expiry.getTime() - signupAt.getTime()) / 86_400_000)).toBe(120);
    // Active during 1st semester
    expect(
      hasActiveMembership("STUDENT", "ACTIVE", expiry, signupAt.getTime() + 60 * 86_400_000)
    ).toBe(true);
    // Inactive immediately after 1st semester ends
    expect(
      hasActiveMembership("STUDENT", "ACTIVE", expiry, expiry.getTime() + 1000)
    ).toBe(false);
  });

  it("defaults freeFirstSemesterEnabled to true in mergeMembershipConfig and honors false", () => {
    const legacy = mergeMembershipConfig({ semesterPriceBdt: 99, semesterDurationDays: 120 });
    expect(legacy.freeFirstSemesterEnabled).toBe(true);

    const disabled = mergeMembershipConfig({ freeFirstSemesterEnabled: false });
    expect(disabled.freeFirstSemesterEnabled).toBe(false);
  });
});

describe("registerUser — SEU Email Gate & Complimentary 1st Semester", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLiveAppSettings.mockResolvedValue({
      features: { registrations: true },
    });
    mocks.getLiveMembershipConfig.mockResolvedValue({
      freeFirstSemesterEnabled: true,
      semesterDurationDays: 120,
    });
    mocks.checkPersistentRateLimit.mockResolvedValue({
      success: true,
      remaining: 4,
      resetInSeconds: 300,
    });
    mocks.userFindFirst.mockResolvedValue(null);
    mocks.departmentFindUnique.mockResolvedValue({ id: "dept_cse" });
    mocks.userCreate.mockResolvedValue({ id: "usr_new_1" });
  });

  it("blocks personal Gmail, non-numeric @seu.edu.bd, and +alias signups", async () => {
    for (const badEmail of [
      "student@gmail.com",
      "tanvir@seu.edu.bd",
      "2021110000123+2@seu.edu.bd",
    ]) {
      const res = await registerUser(buildRegisterForm({ email: badEmail }));
      expect(res.error).toBe(SEU_STUDENT_EMAIL_ERROR);
    }
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it("rejects mismatched studentId vs id@seu.edu.bd prefix", async () => {
    const res = await registerUser(
      buildRegisterForm({
        email: "2021110000123@seu.edu.bd",
        studentId: "2021110000999",
      })
    );
    expect(res.error).toContain("2021110000123");
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it("grants 1st semester ACTIVE pass (120d) to new id@seu.edu.bd student", async () => {
    const before = Date.now();
    const res = await registerUser(buildRegisterForm());
    const after = Date.now();

    expect(res).toEqual({ success: true, freeFirstSemesterGranted: true });
    expect(mocks.userCreate).toHaveBeenCalledTimes(1);
    const createdData = mocks.userCreate.mock.calls[0][0].data;
    expect(createdData.email).toBe("2021110000123@seu.edu.bd");
    expect(createdData.studentId).toBe("2021110000123");
    expect(createdData.membershipStatus).toBe("ACTIVE");
    expect(createdData.membershipExpiresAt).toBeInstanceOf(Date);

    const diffDays = (createdData.membershipExpiresAt.getTime() - before) / 86_400_000;
    expect(diffDays).toBeGreaterThanOrEqual(119.99);
    expect((createdData.membershipExpiresAt.getTime() - after) / 86_400_000).toBeLessThanOrEqual(
      120.01
    );
  });

  it("creates UNPAID account when Admin disables freeFirstSemesterEnabled", async () => {
    mocks.getLiveMembershipConfig.mockResolvedValue({
      freeFirstSemesterEnabled: false,
      semesterDurationDays: 120,
    });

    const res = await registerUser(buildRegisterForm());
    expect(res).toEqual({ success: true, freeFirstSemesterGranted: false });
    const createdData = mocks.userCreate.mock.calls[0][0].data;
    expect(createdData.membershipStatus).toBe("UNPAID");
    expect(createdData.membershipExpiresAt).toBeNull();
  });

  it("prevents re-registering an existing id@seu.edu.bd for a second free semester", async () => {
    mocks.userFindFirst.mockResolvedValueOnce({ id: "usr_existing" });

    const res = await registerUser(buildRegisterForm());
    expect(res.error).toMatch(/already exists/i);
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });
});
