import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getLiveAppSettings: vi.fn(),
  getLiveMembershipConfig: vi.fn(),
  checkPersistentRateLimit: vi.fn(),
  bcryptCompare: vi.fn(),
  userFindFirst: vi.fn(),
  userFindMany: vi.fn(),
  userCreate: vi.fn(),
  userUpdate: vi.fn(),
  accountFindUnique: vi.fn(),
  accountCreate: vi.fn(),
  accountDeleteMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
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
  PrismaAdapter: vi.fn(() => ({})),
}));

vi.mock("bcryptjs", () => ({
  default: {
    compare: (...args: unknown[]) => mocks.bcryptCompare(...args),
  },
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
      findMany: (...args: unknown[]) => mocks.userFindMany(...args),
      create: (...args: unknown[]) => mocks.userCreate(...args),
      update: (...args: unknown[]) => mocks.userUpdate(...args),
    },
    account: {
      findUnique: (...args: unknown[]) => mocks.accountFindUnique(...args),
      create: (...args: unknown[]) => mocks.accountCreate(...args),
      deleteMany: (...args: unknown[]) => mocks.accountDeleteMany(...args),
    },
    $transaction: (...args: unknown[]) => mocks.transaction(...args),
  },
}));

import {
  canRoleUseEmail,
  canRoleUsePasswordAuth,
  extractSeuStudentId,
  isGoogleProfileVerifiedForSeu,
  isPlausibleSeuStudentId,
  isSeuStudentEmail,
  SEU_GOOGLE_SIGNIN_REQUIRED_ERROR,
} from "@/lib/seu-identity";
import { computeFreeFirstSemesterExpiry, hasActiveMembership } from "@/lib/membership";
import { mergeMembershipConfig } from "@/lib/site-config-types";
import { registerUser } from "@/app/register/actions";
import {
  authorizeCredentials,
  createSeuPrismaAdapter,
  handleOAuthSignIn,
} from "@/auth";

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

describe("SEU Student Identity Policy (id@seu.edu.bd + Admission Year Guard)", () => {
  it("accepts valid admission-year 9–16 digit id@seu.edu.bd emails and extracts student ID", () => {
    expect(isSeuStudentEmail("2021110000123@seu.edu.bd", 2026)).toBe(true);
    expect(extractSeuStudentId("  2024200000045@SEU.EDU.BD  ", 2026)).toBe("2024200000045");
    expect(isSeuStudentEmail("201800001@seu.edu.bd", 2026)).toBe(true);
    expect(isSeuStudentEmail("200200001@seu.edu.bd", 2026)).toBe(true);
    expect(isSeuStudentEmail("2026110000001@seu.edu.bd", 2026)).toBe(true);
    expect(isSeuStudentEmail("2027110000001@seu.edu.bd", 2026)).toBe(true);
    expect(isPlausibleSeuStudentId("2023100000123", 2026)).toBe(true);
  });

  it("rejects obvious fake IDs, invalid admission years, short IDs, non-SEU domains, +aliases, and dot tricks", () => {
    const invalid = [
      "123456@seu.edu.bd",
      "12345678@seu.edu.bd",
      "123456789@seu.edu.bd",
      "0000000000@seu.edu.bd",
      "1999110000123@seu.edu.bd",
      "2001110000123@seu.edu.bd",
      "2099110000123@seu.edu.bd",
      "2028110000123@seu.edu.bd", // > referenceYear (2026) + 1
      "student@gmail.com",
      "2021110000123@gmail.com",
      "john.doe@seu.edu.bd",
      "admin@seu.edu.bd",
      "2021110000123+free2@seu.edu.bd",
      "2021.110000123@seu.edu.bd",
      "2021110000123@sub.seu.edu.bd",
      "2021110000123@seu.edu.bd.evil.com",
      "20211100001234567@seu.edu.bd", // 17 digits
      "",
    ];
    for (const email of invalid) {
      expect(isSeuStudentEmail(email, 2026)).toBe(false);
      expect(extractSeuStudentId(email, 2026)).toBeNull();
    }
  });

  it("requires verified SEU Google Workspace profile (email_verified === true && hd === seu.edu.bd)", () => {
    expect(isGoogleProfileVerifiedForSeu({ email_verified: true, hd: "seu.edu.bd" })).toBe(true);
    expect(isGoogleProfileVerifiedForSeu({ email_verified: true, hd: "  SEU.EDU.BD " })).toBe(true);

    expect(isGoogleProfileVerifiedForSeu({ email_verified: false, hd: "seu.edu.bd" })).toBe(false);
    expect(isGoogleProfileVerifiedForSeu({ email_verified: "true", hd: "seu.edu.bd" })).toBe(false);
    expect(isGoogleProfileVerifiedForSeu({ email_verified: true })).toBe(false);
    expect(isGoogleProfileVerifiedForSeu({ email_verified: true, hd: "gmail.com" })).toBe(false);
    expect(isGoogleProfileVerifiedForSeu({ email_verified: true, hd: "sub.seu.edu.bd" })).toBe(
      false
    );
    expect(isGoogleProfileVerifiedForSeu(null)).toBe(false);
  });

  it("exempts ADMIN and DRIVER roles for email & password auth while strictly gating STUDENT accounts", () => {
    expect(canRoleUseEmail("ADMIN", "owner@gmail.com")).toBe(true);
    expect(canRoleUseEmail("ADMIN", "admin@seu.edu.bd")).toBe(true);
    expect(canRoleUseEmail("DRIVER", "driver1@seu.edu.bd")).toBe(true);
    expect(canRoleUseEmail("STUDENT", "owner@gmail.com")).toBe(false);
    expect(canRoleUseEmail("STUDENT", "123456@seu.edu.bd")).toBe(false);
    expect(canRoleUseEmail("STUDENT", "2021110000123@seu.edu.bd")).toBe(true);

    expect(canRoleUsePasswordAuth("ADMIN")).toBe(true);
    expect(canRoleUsePasswordAuth("DRIVER")).toBe(true);
    expect(canRoleUsePasswordAuth("STUDENT")).toBe(false);
    expect(canRoleUsePasswordAuth(null)).toBe(false);
    expect(canRoleUsePasswordAuth(undefined)).toBe(false);
  });
});

describe("Free 1st Semester Rule & Expiration", () => {
  it("grants exactly 1 semester free and expires automatically afterward", () => {
    const signupAt = new Date("2026-12-23T08:00:00Z");
    const expiry = computeFreeFirstSemesterExpiry(120, signupAt);

    expect(Math.round((expiry.getTime() - signupAt.getTime()) / 86_400_000)).toBe(120);
    expect(
      hasActiveMembership("STUDENT", "ACTIVE", expiry, signupAt.getTime() + 60 * 86_400_000)
    ).toBe(true);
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

describe("registerUser — Password Student Registration Disabled", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects password registration unconditionally and never writes to Prisma", async () => {
    const res = await registerUser(buildRegisterForm());
    expect(res).toEqual({ error: SEU_GOOGLE_SIGNIN_REQUIRED_ERROR });
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });
});

describe("authorizeCredentials — Admin/Driver Only Password Sign-In", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkPersistentRateLimit.mockResolvedValue({
      success: true,
      remaining: 9,
      resetInSeconds: 900,
    });
    mocks.bcryptCompare.mockResolvedValue(true);
  });

  it("blocks existing STUDENT accounts from password login with student_google_only", async () => {
    mocks.userFindFirst.mockResolvedValue({
      id: "usr_stu_1",
      email: "2021110000123@seu.edu.bd",
      role: "STUDENT",
      passwordHash: "$2a$12$hashed",
      isBanned: false,
    });

    await expect(
      authorizeCredentials({
        email: "2021110000123@seu.edu.bd",
        password: "StrongPassword123!",
      })
    ).rejects.toMatchObject({ code: "student_google_only" });
  });

  it("throws student_google_only for non-existent id@seu.edu.bd emails (no account enumeration)", async () => {
    mocks.userFindFirst.mockResolvedValue(null);

    await expect(
      authorizeCredentials({
        email: "2024110000999@seu.edu.bd",
        password: "StrongPassword123!",
      })
    ).rejects.toMatchObject({ code: "student_google_only" });
  });

  it("returns null for non-existent non-SEU emails", async () => {
    mocks.userFindFirst.mockResolvedValue(null);

    const res = await authorizeCredentials({
      email: "random@gmail.com",
      password: "StrongPassword123!",
    });
    expect(res).toBeNull();
  });

  it("allows valid ADMIN and DRIVER accounts to sign in with email & password", async () => {
    const adminUser = {
      id: "usr_admin_1",
      email: "admin@seu.edu.bd",
      role: "ADMIN",
      passwordHash: "$2a$12$hashed",
      isBanned: false,
    };
    mocks.userFindFirst.mockResolvedValueOnce(adminUser);

    const adminRes = await authorizeCredentials({
      email: "admin@seu.edu.bd",
      password: "AdminPassword123!",
    });
    expect(adminRes).toEqual(adminUser);

    const driverUser = {
      id: "usr_driver_1",
      email: "driver1@seu.edu.bd",
      role: "DRIVER",
      passwordHash: "$2a$12$hashed",
      isBanned: false,
    };
    mocks.userFindFirst.mockResolvedValueOnce(driverUser);

    const driverRes = await authorizeCredentials({
      email: "driver1@seu.edu.bd",
      password: "DriverPassword123!",
    });
    expect(driverRes).toEqual(driverUser);
  });

  it("blocks banned DRIVER accounts with account_suspended", async () => {
    mocks.userFindFirst.mockResolvedValue({
      id: "usr_driver_banned",
      email: "driver2@seu.edu.bd",
      role: "DRIVER",
      passwordHash: "$2a$12$hashed",
      isBanned: true,
    });

    await expect(
      authorizeCredentials({
        email: "driver2@seu.edu.bd",
        password: "DriverPassword123!",
      })
    ).rejects.toMatchObject({ code: "account_suspended" });
  });
});

describe("handleOAuthSignIn — Verified SEU Google Workspace Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userFindMany.mockResolvedValue([]);
    mocks.accountFindUnique.mockResolvedValue(null);
    mocks.getLiveAppSettings.mockResolvedValue({
      features: { registrations: true },
    });
    mocks.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        account: {
          deleteMany: (...args: unknown[]) => mocks.accountDeleteMany(...args),
          create: (...args: unknown[]) => mocks.accountCreate(...args),
        },
        user: {
          update: (...args: unknown[]) => mocks.userUpdate(...args),
        },
      })
    );
  });

  it("rejects unverified Google email", async () => {
    const res = await handleOAuthSignIn({
      user: { email: "2021110000123@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-1" },
      profile: {
        email: "2021110000123@seu.edu.bd",
        email_verified: false,
        hd: "seu.edu.bd",
      },
    });
    expect(res).toBe("/login?error=Verification");
  });

  it("rejects personal Gmail and fake/short SEU IDs", async () => {
    const gmailRes = await handleOAuthSignIn({
      user: { email: "student@gmail.com" },
      account: { provider: "google", providerAccountId: "g-2" },
      profile: { email: "student@gmail.com", email_verified: true },
    });
    expect(gmailRes).toBe("/login?error=SeuEmailRequired");

    const fakeIdRes = await handleOAuthSignIn({
      user: { email: "123456@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-3" },
      profile: { email: "123456@seu.edu.bd", email_verified: true, hd: "seu.edu.bd" },
    });
    expect(fakeIdRes).toBe("/login?error=SeuEmailRequired");
  });

  it("rejects id@seu.edu.bd profile missing Google Workspace hd=seu.edu.bd", async () => {
    const res = await handleOAuthSignIn({
      user: { email: "2021110000123@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-4" },
      profile: { email: "2021110000123@seu.edu.bd", email_verified: true },
    });
    expect(res).toBe("/login?error=SeuWorkspaceRequired");
  });

  it("never auto-links ADMIN or DRIVER accounts via OAuth email", async () => {
    mocks.userFindMany.mockResolvedValue([
      {
        id: "usr_admin",
        role: "ADMIN",
        isBanned: false,
        email: "admin@seu.edu.bd",
        studentId: null,
        passwordHash: "$2a$12$hash",
        name: "Admin",
      },
    ]);
    mocks.accountFindUnique.mockResolvedValue(null);

    const res = await handleOAuthSignIn({
      user: { email: "admin@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-admin-unlinked" },
      profile: { email: "admin@seu.edu.bd", email_verified: true, hd: "seu.edu.bd" },
    });
    expect(res).toBe("/login?error=OAuthAccountNotLinked");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("atomically links legacy password STUDENT on verified SEU Google login and revokes old password sessions", async () => {
    mocks.userFindMany.mockResolvedValue([
      {
        id: "usr_legacy_stu",
        role: "STUDENT",
        isBanned: false,
        email: "2021110000123@seu.edu.bd",
        studentId: null,
        passwordHash: "$2a$12$oldpasswordhash",
        name: null,
      },
    ]);
    mocks.accountFindUnique.mockResolvedValue(null);

    const res = await handleOAuthSignIn({
      user: { email: "2021110000123@seu.edu.bd", name: "Tanvir Ahmed" },
      account: {
        provider: "google",
        providerAccountId: "g-sub-123",
        type: "oidc",
      },
      profile: {
        email: "2021110000123@seu.edu.bd",
        email_verified: true,
        hd: "seu.edu.bd",
      },
    });

    expect(res).toBe(true);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.accountDeleteMany).toHaveBeenCalledTimes(1);
    expect(mocks.accountCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "usr_legacy_stu",
          provider: "google",
          providerAccountId: "g-sub-123",
        }),
      })
    );
    expect(mocks.userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "usr_legacy_stu" },
        data: expect.objectContaining({
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          passwordHash: null,
          sessionVersion: { increment: 1 },
          name: "Tanvir Ahmed",
        }),
      })
    );
  });

  it("handles concurrent double-click P2002 race gracefully if the same Google account linked to same user", async () => {
    mocks.userFindMany.mockResolvedValue([
      {
        id: "usr_legacy_stu",
        role: "STUDENT",
        isBanned: false,
        email: "2021110000123@seu.edu.bd",
        studentId: "2021110000123",
        passwordHash: null,
        name: "Tanvir",
      },
    ]);
    mocks.accountFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ userId: "usr_legacy_stu" });
    mocks.transaction.mockRejectedValueOnce({ code: "P2002" });

    const res = await handleOAuthSignIn({
      user: { email: "2021110000123@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-sub-123" },
      profile: {
        email: "2021110000123@seu.edu.bd",
        email_verified: true,
        hd: "seu.edu.bd",
      },
    });

    expect(res).toBe(true);
  });

  it("respects features.registrations === false for brand-new students while allowing verified new students when open", async () => {
    mocks.getLiveAppSettings.mockResolvedValueOnce({
      features: { registrations: false },
    });
    const pausedRes = await handleOAuthSignIn({
      user: { email: "2024110000088@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-new-1" },
      profile: {
        email: "2024110000088@seu.edu.bd",
        email_verified: true,
        hd: "seu.edu.bd",
      },
    });
    expect(pausedRes).toBe("/login?error=RegistrationsPaused");

    mocks.getLiveAppSettings.mockResolvedValueOnce({
      features: { registrations: true },
    });
    const openRes = await handleOAuthSignIn({
      user: { email: "2024110000088@seu.edu.bd" },
      account: { provider: "google", providerAccountId: "g-new-1" },
      profile: {
        email: "2024110000088@seu.edu.bd",
        email_verified: true,
        hd: "seu.edu.bd",
      },
    });
    expect(openRes).toBe(true);
  });
});

describe("createSeuPrismaAdapter().createUser — Verified SEU Google Provisioning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLiveMembershipConfig.mockResolvedValue({
      freeFirstSemesterEnabled: true,
      semesterDurationDays: 120,
    });
    mocks.userCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "usr_google_new",
      ...data,
    }));
  });

  it("grants 1st semester ACTIVE pass (120d) and sets emailVerified on first SEU Google sign-in", async () => {
    const adapter = createSeuPrismaAdapter();
    const before = Date.now();
    await adapter.createUser!({
      id: "ignored",
      name: "Nusrat Jahan",
      email: "2023110000456@SEU.EDU.BD",
      emailVerified: null,
      image: "https://lh3.googleusercontent.com/avatar.png",
    });
    const after = Date.now();

    expect(mocks.userCreate).toHaveBeenCalledTimes(1);
    const createdData = mocks.userCreate.mock.calls[0][0].data;
    expect(createdData.email).toBe("2023110000456@seu.edu.bd");
    expect(createdData.studentId).toBe("2023110000456");
    expect(createdData.emailVerified).toBeInstanceOf(Date);
    expect(createdData.membershipStatus).toBe("ACTIVE");
    expect(createdData.membershipExpiresAt).toBeInstanceOf(Date);

    const diffDays = (createdData.membershipExpiresAt.getTime() - before) / 86_400_000;
    expect(diffDays).toBeGreaterThanOrEqual(119.99);
    expect((createdData.membershipExpiresAt.getTime() - after) / 86_400_000).toBeLessThanOrEqual(
      120.01
    );
  });

  it("creates UNPAID user when Admin disables freeFirstSemesterEnabled", async () => {
    mocks.getLiveMembershipConfig.mockResolvedValue({
      freeFirstSemesterEnabled: false,
      semesterDurationDays: 120,
    });

    const adapter = createSeuPrismaAdapter();
    await adapter.createUser!({
      id: "ignored",
      name: "Nusrat Jahan",
      email: "2023110000456@seu.edu.bd",
      emailVerified: null,
      image: null,
    });

    const createdData = mocks.userCreate.mock.calls[0][0].data;
    expect(createdData.membershipStatus).toBe("UNPAID");
    expect(createdData.membershipExpiresAt).toBeNull();
  });

  it("refuses to create a user for fake or non-SEU emails", async () => {
    const adapter = createSeuPrismaAdapter();
    await expect(
      adapter.createUser!({
        id: "ignored",
        name: "Fake",
        email: "123456@seu.edu.bd",
        emailVerified: null,
        image: null,
      })
    ).rejects.toThrow("SEU_STUDENT_EMAIL_REQUIRED");
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });
});
