import "server-only";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import type { Role } from "@prisma/client";

export interface AuthenticatedUser {
  id: string;
  role: Role;
  name: string | null;
}

export type AuthGuardResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; status: 401 | 403; error: string };

async function loadActiveUser(): Promise<AuthGuardResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, name: true, isBanned: true },
  });

  if (!user || user.isBanned) {
    return { ok: false, status: 403, error: "Account is unavailable or suspended" };
  }

  return {
    ok: true,
    user: { id: user.id, role: user.role, name: user.name },
  };
}

/** Allows any authenticated non-banned user (STUDENT, DRIVER, or ADMIN). */
export async function requireAuthenticatedUser(): Promise<AuthGuardResult> {
  return loadActiveUser();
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

/** Allows active STUDENT or ADMIN accounts and blocks DRIVER accounts from student features. */
export async function requireStudentOrAdmin(): Promise<AuthGuardResult> {
  const res = await loadActiveUser();
  if (!res.ok) return res;
  if (res.user.role === "DRIVER") {
    return { ok: false, status: 403, error: "Forbidden: Driver accounts can only access the Driver Portal" };
  }
  return res;
}
