"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin, requireStudentOrAdminAllowUnpaid } from "@/lib/auth-guards";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { assertPageWritable, isFeatureEnabledForRole } from "@/lib/site-config";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  NINETY_DAYS_SEC,
  checkCpLeaderboardAccess,
  fetchRecentSolvedCount,
  getCachedCpLeaderboardSnapshot,
  loadCpLeaderboardFromSource,
  sanitizeCfAvatar,
  type CfApiUser,
  type CfLeaderboardEntry,
  type CpLeaderboardResponse,
} from "@/lib/cp-leaderboard";

export type { CfLeaderboardEntry, CpLeaderboardResponse };

function computeVerificationCode(userId: string): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing AUTH_SECRET / NEXTAUTH_SECRET for Codeforces verification");
    }
  }
  const effectiveSecret = secret || "seu-companion-dev-cp-verify";
  const digest = crypto
    .createHmac("sha256", effectiveSecret)
    .update(`cp-verify:${userId}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `SEU-${digest}`;
}

const handleSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(2, "Codeforces handle is too short")
    .max(30, "Codeforces handle is too long")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Invalid Codeforces handle characters"),
  batch: z.string().trim().max(20).optional(),
});

export async function getCpLeaderboard(options?: {
  forceRefresh?: boolean;
}): Promise<CpLeaderboardResponse> {
  try {
    const accessErr = await checkCpLeaderboardAccess();
    if (accessErr) {
      return { data: [], lastSyncedAt: null, stale: false, error: accessErr };
    }

    if (!options?.forceRefresh) {
      return await getCachedCpLeaderboardSnapshot();
    }

    const reqHeaders = await headers();
    const clientIp = resolveClientIp(reqHeaders) || "unknown";
    const rl = await checkPersistentRateLimit(`cp-refresh:${clientIp}`, {
      maxRequests: 4,
      windowSeconds: 300,
    });
    if (!rl.success) {
      const cached = await getCachedCpLeaderboardSnapshot();
      return {
        ...cached,
        stale: true,
        error: "Ratings were recently synced. Showing cached standings.",
      };
    }

    const fresh = await loadCpLeaderboardFromSource(true);
    if (!fresh.stale) {
      updateTag(CACHE_TAGS.cpLeaderboard);
      return fresh;
    }
    return {
      ...fresh,
      error: "Codeforces API is temporarily busy. Showing cached standings.",
    };
  } catch (err) {
    console.error("CP leaderboard error:", err);
    return { data: [], lastSyncedAt: null, stale: true, error: "Failed to load leaderboard" };
  }
}

export async function getMyCpProfile() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { data: null, verificationCode: null };
  const verificationCode = computeVerificationCode(guard.user.id);
  try {
    const mine = await prisma.cpProfile.findUnique({
      where: { userId: guard.user.id },
      select: { handle: true, batch: true },
    });
    return { data: mine, verificationCode };
  } catch {
    return { data: null, verificationCode };
  }
}

export async function linkCodeforcesHandle(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    return {
      error:
        guard.status === 402
          ? "An active SEU Student Pass is required to link your Codeforces handle. Activate your pass at /activate."
          : guard.status === 503
            ? guard.error
            : "Please sign in with an active SEU Student Pass to link your Codeforces handle.",
    };
  }

  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("cpLeaderboard", guard.user.role))
  ) {
    return { error: "CP Leaderboard handle linking is temporarily paused by the administrator." };
  }

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/tools/cp-leaderboard",
      guard.user.role,
      "CP Leaderboard"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`cp-link:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many attempts. Please try again later." };

  const parsed = handleSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid handle" };
  }

  let verified: CfApiUser | null = null;
  try {
    const verifyRes = await fetch(
      `https://codeforces.com/api/user.info?handles=${encodeURIComponent(parsed.data.handle)}&checkHistoricHandles=true`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) }
    );
    if (verifyRes.status === 429 || verifyRes.status >= 500) {
      return { error: "Codeforces API is temporarily busy. Please try again in a minute." };
    }
    const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
      status?: string;
      result?: CfApiUser[];
    };
    if (!verifyRes.ok || verifyJson.status !== "OK" || !verifyJson.result?.[0]?.handle) {
      return { error: `Codeforces handle "${parsed.data.handle}" was not found.` };
    }
    verified = verifyJson.result[0];
  } catch {
    return { error: "Could not reach Codeforces API to verify handle. Try again shortly." };
  }

  const canonicalHandle = verified.handle!;

  // Require Codeforces profile ownership check when linking a new or changed handle (prevents handle hijacking/squatting)
  const existingMine = await prisma.cpProfile.findUnique({
    where: { userId: guard.user.id },
    select: { handle: true },
  });
  const isChangingHandle =
    !existingMine || existingMine.handle.toLowerCase() !== canonicalHandle.toLowerCase();

  if (isChangingHandle && guard.user.role !== "ADMIN") {
    const expectedCode = computeVerificationCode(guard.user.id);
    const cfProfileFields = [verified.firstName, verified.lastName, verified.organization]
      .filter((s): s is string => typeof s === "string")
      .join(" ");
    if (!cfProfileFields.toUpperCase().includes(expectedCode)) {
      return {
        error: `Verify ownership of "${canonicalHandle}": temporarily put ${expectedCode} in your Codeforces First Name or Organization (Settings -> Social), click Verify & Join, then remove it.`,
      };
    }
  }
  const safeRating = Number.isFinite(verified.rating) ? Math.max(0, Math.round(verified.rating!)) : 0;
  const safeMax = Number.isFinite(verified.maxRating)
    ? Math.max(safeRating, Math.round(verified.maxRating!))
    : safeRating;
  const cutoffSec = Math.floor(Date.now() / 1000) - NINETY_DAYS_SEC;
  const recentSolved = (await fetchRecentSolvedCount(canonicalHandle, cutoffSec)) ?? 0;

  try {
    await prisma.cpProfile.upsert({
      where: { userId: guard.user.id },
      update: {
        handle: canonicalHandle,
        displayName: guard.user.name,
        batch: parsed.data.batch || null,
        rating: safeRating,
        maxRating: safeMax,
        cfRank: verified.rank || "unrated",
        avatar: sanitizeCfAvatar(verified.titlePhoto),
        recentSolved,
        lastOnlineAt:
          typeof verified.lastOnlineTimeSeconds === "number"
            ? Math.round(verified.lastOnlineTimeSeconds)
            : null,
        lastSyncedAt: new Date(),
      },
      create: {
        userId: guard.user.id,
        handle: canonicalHandle,
        displayName: guard.user.name,
        batch: parsed.data.batch || null,
        rating: safeRating,
        maxRating: safeMax,
        cfRank: verified.rank || "unrated",
        avatar: sanitizeCfAvatar(verified.titlePhoto),
        recentSolved,
        lastOnlineAt:
          typeof verified.lastOnlineTimeSeconds === "number"
            ? Math.round(verified.lastOnlineTimeSeconds)
            : null,
        lastSyncedAt: new Date(),
      },
    });
    updateTag(CACHE_TAGS.cpLeaderboard);
    revalidatePath("/tools/cp-leaderboard");
    return { success: true, handle: canonicalHandle };
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return { error: "That Codeforces handle is already linked to another account." };
    }
    return { error: "Failed to link Codeforces handle" };
  }
}

export async function removeMyCpProfile() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { error: guard.status === 503 ? guard.error : "Unauthorized" };

  const rl = await checkPersistentRateLimit(`cp-unlink:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many requests. Please try again later." };

  try {
    await prisma.cpProfile.deleteMany({ where: { userId: guard.user.id } });
    updateTag(CACHE_TAGS.cpLeaderboard);
    revalidatePath("/tools/cp-leaderboard");
    return { success: true };
  } catch {
    return { error: "Failed to unlink Codeforces handle" };
  }
}
