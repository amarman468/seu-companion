"use server";

import crypto from "node:crypto";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { assertPageWritable, isFeatureEnabledForRole } from "@/lib/site-config";
import { headers } from "next/headers";
import { revalidatePath, revalidateTag, unstable_cache, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { z } from "zod";

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes DB cache
const SYNC_COOLDOWN_MS = 60 * 1000; // Prevent concurrent/burst CF sync storms
const SYNC_BUDGET_MS = 4500; // Strict wall-clock budget for external CF API calls
const SOLVED_BATCH_SIZE = 4; // Max user.status calls per sync cycle
const NINETY_DAYS_SEC = 90 * 24 * 60 * 60;
const CHUNK_SIZE = 40;

let activeSyncPromise: Promise<boolean> | null = null;
let lastSyncAttemptMs = 0;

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

export interface CfLeaderboardEntry {
  rank: number;
  handle: string;
  displayName: string | null;
  batch: string | null;
  rating: number;
  maxRating: number;
  cfRank: string;
  avatar: string | null;
  recentSolved: number;
  lastOnlineAt: number | null;
  isActive: boolean;
  profileUrl: string;
}

export interface CpLeaderboardResponse {
  data: CfLeaderboardEntry[];
  lastSyncedAt: string | null;
  stale: boolean;
  error?: string;
}

interface CfApiUser {
  handle?: string;
  firstName?: string;
  lastName?: string;
  organization?: string;
  rating?: number;
  maxRating?: number;
  rank?: string;
  titlePhoto?: string;
  lastOnlineTimeSeconds?: number;
}

interface CfSubmission {
  verdict?: string;
  creationTimeSeconds?: number;
  problem?: { contestId?: number; index?: string; name?: string };
}

function sanitizeCfAvatar(url?: string | null): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://userpic.codeforces.org/")) return trimmed;
  if (trimmed.startsWith("//userpic.codeforces.org/")) return `https:${trimmed}`;
  return null;
}

async function fetchCfUserChunk(
  handles: string[],
  deadlineMs?: number
): Promise<Map<string, CfApiUser>> {
  const result = new Map<string, CfApiUser>();
  if (handles.length === 0) return result;

  if (deadlineMs !== undefined && deadlineMs - Date.now() < 400) {
    throw new Error("CF_BUDGET_EXCEEDED");
  }

  const timeoutMs =
    deadlineMs !== undefined ? Math.max(400, Math.min(4000, deadlineMs - Date.now())) : 8000;
  const query = handles.map((h) => encodeURIComponent(h)).join(";");
  const res = await fetch(
    `https://codeforces.com/api/user.info?handles=${query}&checkHistoricHandles=true`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    }
  );

  // Immediately abort on rate-limiting or server outage before attempting any bisection
  if (res.status === 429 || res.status >= 500) {
    throw new Error(`CF_BUSY_${res.status}`);
  }

  if (res.ok) {
    const json = (await res.json().catch(() => ({}))) as { status?: string; result?: CfApiUser[] };
    if (json.status === "OK" && Array.isArray(json.result) && json.result.length === handles.length) {
      handles.forEach((orig, idx) => {
        const u = json.result![idx];
        if (u && typeof u.handle === "string") {
          result.set(orig.toLowerCase(), u);
        }
      });
      return result;
    }
  }

  // If a batch returns HTTP 400 because ONE handle was deleted/invalid, bisect cleanly so valid handles survive
  if (res.status === 400 && handles.length > 1) {
    if (deadlineMs !== undefined && deadlineMs - Date.now() < 600) {
      throw new Error("CF_BUDGET_EXCEEDED");
    }
    const mid = Math.floor(handles.length / 2);
    const left = await fetchCfUserChunk(handles.slice(0, mid), deadlineMs);
    const right = await fetchCfUserChunk(handles.slice(mid), deadlineMs);
    for (const [k, v] of left) result.set(k, v);
    for (const [k, v] of right) result.set(k, v);
    return result;
  }

  return result;
}

async function fetchRecentSolvedCount(
  handle: string,
  cutoffSec: number,
  timeoutMs = 6000
): Promise<number | null> {
  try {
    const res = await fetch(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=150`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(Math.max(400, Math.min(6000, timeoutMs))),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as {
      status?: string;
      result?: CfSubmission[];
    };
    if (json.status !== "OK" || !Array.isArray(json.result)) return null;

    const solvedKeys = new Set<string>();
    for (const sub of json.result) {
      if (typeof sub.creationTimeSeconds !== "number" || sub.creationTimeSeconds < cutoffSec) {
        break;
      }
      if (sub.verdict === "OK" && sub.problem) {
        const key = `${sub.problem.contestId ?? "x"}-${sub.problem.index ?? ""}-${sub.problem.name ?? ""}`;
        solvedKeys.add(key);
      }
    }
    return solvedKeys.size;
  } catch {
    return null;
  }
}

function buildEntries(
  profiles: Array<{
    handle: string;
    displayName: string | null;
    batch: string | null;
    rating: number;
    maxRating: number;
    cfRank: string;
    avatar: string | null;
    recentSolved: number;
    lastOnlineAt: number | null;
  }>
): CfLeaderboardEntry[] {
  const cutoffSec = Math.floor(Date.now() / 1000) - NINETY_DAYS_SEC;
  return profiles
    .map((p) => {
      const isActive =
        p.recentSolved > 0 || (typeof p.lastOnlineAt === "number" && p.lastOnlineAt >= cutoffSec);
      return {
        rank: 0,
        handle: p.handle,
        displayName: p.displayName,
        batch: p.batch,
        rating: p.rating,
        maxRating: p.maxRating,
        cfRank: p.cfRank || "unrated",
        avatar: sanitizeCfAvatar(p.avatar),
        recentSolved: p.recentSolved,
        lastOnlineAt: p.lastOnlineAt,
        isActive,
        profileUrl: `https://codeforces.com/profile/${encodeURIComponent(p.handle)}`,
      };
    })
    .sort(
      (a, b) =>
        b.maxRating - a.maxRating ||
        b.rating - a.rating ||
        b.recentSolved - a.recentSolved ||
        a.handle.localeCompare(b.handle)
    )
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

async function loadCpLeaderboardFromSource(forceRefresh: boolean): Promise<CpLeaderboardResponse> {
  let profiles = await prisma.cpProfile.findMany({
    orderBy: [{ maxRating: "desc" }, { createdAt: "asc" }],
    take: 100,
  });

  if (profiles.length === 0) {
    return { data: [], lastSyncedAt: null, stale: false };
  }

  const nowMs = Date.now();
  const oldestSync = profiles.reduce<number | null>((min, p) => {
    if (!p.lastSyncedAt) return 0;
    const ts = p.lastSyncedAt.getTime();
    return min === null ? ts : Math.min(min, ts);
  }, null);

  const needsSync =
    forceRefresh ||
    oldestSync === null ||
    oldestSync === 0 ||
    nowMs - oldestSync > CACHE_TTL_MS;

  let stale = false;

  const canAttemptSync = forceRefresh || nowMs - lastSyncAttemptMs > SYNC_COOLDOWN_MS;

  if (needsSync && canAttemptSync) {
    const joinedExistingSync = Boolean(activeSyncPromise);
    if (!activeSyncPromise) {
      lastSyncAttemptMs = nowMs;
      activeSyncPromise = (async () => {
        try {
          // Distributed DB-backed cooldown shared across serverless instances
          const globalCooldown = await checkPersistentRateLimit("cp-global-sync", {
            maxRequests: 1,
            windowSeconds: 60,
          });
          if (!globalCooldown.success) {
            return true;
          }

          const budgetDeadlineMs = Date.now() + SYNC_BUDGET_MS;
          const cfMap = new Map<string, CfApiUser>();
          for (let i = 0; i < profiles.length; i += CHUNK_SIZE) {
            if (Date.now() + 400 >= budgetDeadlineMs) {
              throw new Error("CF_BUDGET_EXCEEDED");
            }
            const chunkHandles = profiles.slice(i, i + CHUNK_SIZE).map((p) => p.handle);
            const partial = await fetchCfUserChunk(chunkHandles, budgetDeadlineMs);
            for (const [k, v] of partial) cfMap.set(k, v);
          }

          const cutoffSec = Math.floor(nowMs / 1000) - NINETY_DAYS_SEC;
          // Rotate 90-day solved refreshes evenly across ALL profiles using a deterministic window offset
          const batchSize = Math.min(SOLVED_BATCH_SIZE, profiles.length);
          const windowIndex = Math.floor(nowMs / CACHE_TTL_MS);
          const startOffset = (windowIndex * batchSize) % profiles.length;
          const solvedTargets: typeof profiles = [];
          for (let idx = 0; idx < batchSize; idx++) {
            solvedTargets.push(profiles[(startOffset + idx) % profiles.length]);
          }
          const solvedMap = new Map<string, number>();
          for (const prof of solvedTargets) {
            const remainingMs = budgetDeadlineMs - Date.now();
            if (remainingMs < 500) break;
            const cf = cfMap.get(prof.handle.toLowerCase());
            if (!cf) continue;
            const targetHandle = cf.handle || prof.handle;
            const count = await fetchRecentSolvedCount(targetHandle, cutoffSec, remainingMs);
            if (count !== null) {
              solvedMap.set(prof.id, count);
            }
          }

          const syncedAt = new Date();
          // Chunk DB updates (10 at a time) & ALWAYS stamp lastSyncedAt so a deleted CF handle never poisons cache
          const DB_BATCH = 10;
          for (let i = 0; i < profiles.length; i += DB_BATCH) {
            const slice = profiles.slice(i, i + DB_BATCH);
            await Promise.all(
              slice.map(async (p) => {
                const cf = cfMap.get(p.handle.toLowerCase());
                if (!cf) {
                  p.lastSyncedAt = syncedAt;
                  await prisma.cpProfile.update({
                    where: { id: p.id },
                    data: { lastSyncedAt: syncedAt },
                  });
                  return;
                }
                const safeRating = Number.isFinite(cf.rating) ? Math.max(0, Math.round(cf.rating!)) : 0;
                const safeMax = Number.isFinite(cf.maxRating)
                  ? Math.max(safeRating, Math.round(cf.maxRating!))
                  : safeRating;
                const safeOnline =
                  typeof cf.lastOnlineTimeSeconds === "number" &&
                  Number.isFinite(cf.lastOnlineTimeSeconds)
                    ? Math.round(cf.lastOnlineTimeSeconds)
                    : p.lastOnlineAt;
                const nextSolved = solvedMap.has(p.id) ? solvedMap.get(p.id)! : p.recentSolved;
                const nextAvatar = sanitizeCfAvatar(cf.titlePhoto) ?? p.avatar;

                p.rating = safeRating;
                p.maxRating = safeMax;
                p.cfRank = cf.rank || "unrated";
                p.avatar = nextAvatar;
                p.recentSolved = nextSolved;
                p.lastOnlineAt = safeOnline;
                p.lastSyncedAt = syncedAt;

                await prisma.cpProfile.update({
                  where: { id: p.id },
                  data: {
                    rating: safeRating,
                    maxRating: safeMax,
                    cfRank: cf.rank || "unrated",
                    avatar: nextAvatar,
                    recentSolved: nextSolved,
                    lastOnlineAt: safeOnline,
                    lastSyncedAt: syncedAt,
                  },
                });

                // Sync renamed Codeforces handle in an isolated try/catch (ignore unique collisions)
                if (cf.handle && cf.handle !== p.handle) {
                  try {
                    await prisma.cpProfile.update({
                      where: { id: p.id },
                      data: { handle: cf.handle },
                    });
                    p.handle = cf.handle;
                  } catch (renameErr: unknown) {
                    if (
                      !(
                        renameErr &&
                        typeof renameErr === "object" &&
                        "code" in renameErr &&
                        (renameErr as { code: string }).code === "P2002"
                      )
                    ) {
                      console.warn("Codeforces handle rename sync failed:", renameErr);
                    }
                  }
                }
              })
            );
          }
          return false;
        } catch (syncErr) {
          console.warn("Codeforces sync fallback to cached ratings:", syncErr);
          return true;
        } finally {
          activeSyncPromise = null;
        }
      })();
    }
    stale = await activeSyncPromise;
    // Concurrent waiters must re-read the freshly persisted rows instead of returning pre-sync snapshots
    if (joinedExistingSync && !stale) {
      profiles = await prisma.cpProfile.findMany({
        orderBy: [{ maxRating: "desc" }, { createdAt: "asc" }],
        take: 100,
      });
    }
  } else if (needsSync) {
    stale = true;
  }

  const latestSyncMs = profiles
    .map((p) => p.lastSyncedAt?.getTime() ?? 0)
    .reduce((a, b) => Math.max(a, b), 0);

  return {
    data: buildEntries(profiles),
    lastSyncedAt: latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null,
    stale,
  };
}

const getCachedCpLeaderboardSnapshot = unstable_cache(
  async () => loadCpLeaderboardFromSource(false),
  ["cp-leaderboard-snapshot-v1"],
  { tags: [CACHE_TAGS.cpLeaderboard], revalidate: 120 }
);

/**
 * Fast SSR reader: serves cached DB standings immediately with zero external Codeforces HTTP calls,
 * and signals whether a background refresh via `after()` should run.
 */
export async function getCpLeaderboardCachedOnly(): Promise<
  CpLeaderboardResponse & { needsRefresh: boolean }
> {
  try {
    const profiles = await prisma.cpProfile.findMany({
      orderBy: [{ maxRating: "desc" }, { createdAt: "asc" }],
      take: 100,
    });

    if (profiles.length === 0) {
      return { data: [], lastSyncedAt: null, stale: false, needsRefresh: false };
    }

    const nowMs = Date.now();
    const oldestSync = profiles.reduce<number | null>((min, p) => {
      if (!p.lastSyncedAt) return 0;
      const ts = p.lastSyncedAt.getTime();
      return min === null ? ts : Math.min(min, ts);
    }, null);

    const needsRefresh =
      oldestSync === null || oldestSync === 0 || nowMs - oldestSync > CACHE_TTL_MS;

    const latestSyncMs = profiles
      .map((p) => p.lastSyncedAt?.getTime() ?? 0)
      .reduce((a, b) => Math.max(a, b), 0);

    return {
      data: buildEntries(profiles),
      lastSyncedAt: latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null,
      stale: needsRefresh,
      needsRefresh,
    };
  } catch (err) {
    console.error("CP leaderboard cached SSR load error:", err);
    return {
      data: [],
      lastSyncedAt: null,
      stale: true,
      needsRefresh: false,
      error: "Failed to load leaderboard",
    };
  }
}

export async function refreshCpLeaderboardInBackground(): Promise<void> {
  try {
    const res = await loadCpLeaderboardFromSource(false);
    if (!res.stale) {
      try {
        revalidateTag(CACHE_TAGS.cpLeaderboard, { expire: 0 });
      } catch {
        // Ignore outside request context
      }
    }
  } catch (err) {
    console.warn("CP leaderboard background refresh skipped:", err);
  }
}

export async function getCpLeaderboard(options?: { forceRefresh?: boolean }): Promise<CpLeaderboardResponse> {
  try {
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
  const guard = await requireStudentOrAdmin();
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
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: "Unauthorized" };

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/tools/cp-leaderboard",
      guard.user.role,
      "CP Leaderboard"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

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
