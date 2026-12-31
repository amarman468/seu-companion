"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import {
  requireStudentOrAdmin,
  requireStudentOrAdminAllowUnpaid,
} from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable, getLiveAppSettings } from "@/lib/site-config";
import {
  generateUmsSyncToken,
  getUmsSyncSummaryForUser,
  revokeActiveUmsSyncTokens,
} from "@/lib/ums-sync";

export async function getUmsSyncDashboardState() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { ok: false as const, error: guard.error };

  try {
    const [summary, settings] = await Promise.all([
      getUmsSyncSummaryForUser(guard.user.id),
      getLiveAppSettings(),
    ]);
    return {
      ok: true as const,
      data: summary,
      featureEnabled: guard.user.role === "ADMIN" || settings.features.umsSync !== false,
    };
  } catch (err) {
    console.error("Failed to fetch UMS sync state:", err);
    return { ok: false as const, error: "Failed to load UMS sync status." };
  }
}

export async function createUmsSyncTokenAction(
  source: "extension" | "mobile_webview" = "extension"
) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { ok: false as const, error: guard.error };

  const settings = await getLiveAppSettings();
  if (guard.user.role !== "ADMIN" && settings.features.umsSync === false) {
    return {
      ok: false as const,
      error: "UMS 1-Click Sync is currently paused by Campus Admin.",
    };
  }

  const readOnlyErr = await assertPageWritable(
    "/dashboard/ums-sync",
    guard.user.role,
    "UMS 1-Click Sync"
  );
  if (readOnlyErr) return { ok: false as const, error: readOnlyErr };

  const rl = await checkPersistentRateLimit(`ums-token:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 60 * 60,
  });
  if (!rl.success) {
    return {
      ok: false as const,
      error: "Too many sync codes generated. Please wait before requesting another code.",
    };
  }

  try {
    const safeSource = source === "mobile_webview" ? "mobile_webview" : "extension";
    const { token, expiresAt } = await generateUmsSyncToken(guard.user.id, safeSource);
    return {
      ok: true as const,
      token,
      expiresAt: expiresAt.toISOString(),
    };
  } catch (err) {
    console.error("Failed to generate UMS sync token:", err);
    return { ok: false as const, error: "Failed to generate sync code." };
  }
}

export async function revokeUmsSyncTokensAction() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { ok: false as const, error: guard.error };

  try {
    const revoked = await revokeActiveUmsSyncTokens(guard.user.id);
    revalidatePath("/dashboard/ums-sync");
    return { ok: true as const, revoked };
  } catch (err) {
    console.error("Failed to revoke UMS sync tokens:", err);
    return { ok: false as const, error: "Failed to revoke active sync code." };
  }
}

/**
 * Unconditional privacy deletion: students can delete their synced UMS tuition ledger
 * snapshot at any time, even after a Student Pass expires or when read-only.
 */
export async function clearSyncedTuitionSnapshotAction() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { ok: false as const, error: guard.error };

  try {
    await prisma.studentTuitionSnapshot.deleteMany({
      where: { userId: guard.user.id },
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/ums-sync");
    return { ok: true as const };
  } catch (err) {
    console.error("Failed to delete tuition snapshot:", err);
    return { ok: false as const, error: "Failed to delete synced tuition snapshot." };
  }
}
