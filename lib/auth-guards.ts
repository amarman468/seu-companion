import "server-only";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { hasActiveMembership } from "@/lib/membership";
import { canRoleUseEmail, SEU_STUDENT_EMAIL_ERROR } from "@/lib/seu-identity";
import { getLiveAppSettings } from "@/lib/site-config";
import type { MembershipStatus, Role } from "@prisma/client";

interface AuthenticatedUser {
  id: string;
  role: Role;
  name: string | null;
  email: string;
  membershipStatus: MembershipStatus;
  membershipExpiresAt: Date | null;
  hasActiveMembership: boolean;
}

type AuthGuardResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; status: 401 | 402 | 403 | 503; error: string };

async function loadActiveUser(): Promise<AuthGuardResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      name: true,
      email: true,
      isBanned: true,
      sessionVersion: true,
      membershipStatus: true,
      membershipExpiresAt: true,
    },
  });

  if (!user || user.isBanned) {
    return { ok: false, status: 403, error: "Account is unavailable or suspended" };
  }

  if (
    typeof session.user.sessionVersion === "number" &&
    session.user.sessionVersion !== user.sessionVersion
  ) {
    return { ok: false, status: 401, error: "Session expired. Please sign in again." };
  }

  if (!canRoleUseEmail(user.role, user.email)) {
    return { ok: false, status: 403, error: SEU_STUDENT_EMAIL_ERROR };
  }

  if (user.role !== "ADMIN") {
    try {
      if (typeof getLiveAppSettings === "function") {
        const appSettings = await getLiveAppSettings();
        if (appSettings?.maintenanceMode) {
          return {
            ok: false,
            status: 503,
            error:
              appSettings.maintenanceMessage ||
              "SEU Companion is undergoing scheduled maintenance. Please check back shortly.",
          };
        }
      }
    } catch {
      // Fall back cleanly if site-config is mocked/unavailable
    }
  }

  const activeMember = hasActiveMembership(
    user.role,
    user.membershipStatus,
    user.membershipExpiresAt
  );

  return {
    ok: true,
    user: {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      membershipStatus: user.membershipStatus,
      membershipExpiresAt: user.membershipExpiresAt,
      hasActiveMembership: activeMember,
    },
  };
}

/** Allows any authenticated non-banned user (STUDENT, DRIVER, or ADMIN), regardless of payment status. */
export async function requireAuthenticatedUser(): Promise<AuthGuardResult> {
  return loadActiveUser();
}

/** Allows active or unpaid STUDENT/ADMIN accounts (blocks DRIVER & banned). Used for /activate payment actions. */
export async function requireStudentOrAdminAllowUnpaid(): Promise<AuthGuardResult> {
  const res = await loadActiveUser();
  if (!res.ok) return res;
  if (res.user.role === "DRIVER") {
    return { ok: false, status: 403, error: "Forbidden: Driver accounts can only access the Driver Portal" };
  }
  return res;
}

/** Allows only active ADMIN accounts (live DB check). */
export async function requireAdmin(): Promise<AuthGuardResult> {
  const res = await loadActiveUser();
  if (!res.ok) return res;
  if (res.user.role !== "ADMIN") {
    return { ok: false, status: 403, error: "Unauthorized: Admin access required" };
  }
  return res;
}

/** Allows only active DRIVER or ADMIN accounts (live DB check). */
export async function requireDriverOrAdmin(): Promise<AuthGuardResult> {
  const res = await loadActiveUser();
  if (!res.ok) return res;
  if (res.user.role !== "DRIVER" && res.user.role !== "ADMIN") {
    return { ok: false, status: 403, error: "Unauthorized: Driver or Admin access required" };
  }
  return res;
}

/**
 * Allows paid/active STUDENT or ADMIN accounts and blocks DRIVER accounts & unpaid/expired students.
 * Enforces the Student Dashboard paywall across all protected Server Actions and API routes.
 */
export async function requireStudentOrAdmin(): Promise<AuthGuardResult> {
  const res = await loadActiveUser();
  if (!res.ok) return res;
  if (res.user.role === "DRIVER") {
    return { ok: false, status: 403, error: "Forbidden: Driver accounts can only access the Driver Portal" };
  }
  if (!res.user.hasActiveMembership) {
    return {
      ok: false,
      status: 402,
      error: "An active SEU Companion Student Pass is required. Activate your pass at /activate.",
    };
  }
  return res;
}
