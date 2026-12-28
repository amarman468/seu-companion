import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { getLiveAppSettings } from "@/lib/site-config";
import { CACHE_TAGS } from "@/lib/cache-tags";

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes DB cache
const SYNC_COOLDOWN_MS = 60 * 1000; // Prevent concurrent/burst CF sync storms
const SYNC_BUDGET_MS = 4500; // Strict wall-clock budget for external CF API calls
const SOLVED_BATCH_SIZE = 4; // Max user.status calls per sync cycle
export const NINETY_DAYS_SEC = 90 * 24 * 60 * 60;
const CHUNK_SIZE = 40;
const DISPLAY_LIMIT = 100;
const SYNC_BATCH_LIMIT = 100;

let activeSyncPromise: Promise<boolean> | null = null;
let lastSyncAttemptMs = 0;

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

export interface CfApiUser {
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

export function sanitizeCfAvatar(url?: string | null): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://userpic.codeforces.org/")) return trimmed;
  if (trimmed.startsWith("//userpic.codeforces.org/")) return `https:${trimmed}`;
  return null;
}

async function resolveLivePublicRole(): Promise<string | null> {
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, isBanned: true },
    });
    if (!dbUser || dbUser.isBanned) return null;
    return dbUser.role;
  } catch {
    return null;
  }
}

/**
 * Enforces maintenanceMode and features.cpLeaderboard for non-admins (live DB role check).
 * Returns null if accessible, or a user-facing error string if blocked.
 */
export async function checkCpLeaderboardAccess(): Promise<string | null> {
  const role = await resolveLivePublicRole();
  if (role === "ADMIN") return null;

  try {
    if (typeof getLiveAppSettings === "function") {
      const settings = await getLiveAppSettings();
      if (settings?.maintenanceMode) {
        return (
          settings.maintenanceMessage ||
          "SEU Companion is undergoing scheduled maintenance. Please check back shortly."
        );
      }
      if (settings?.features?.cpLeaderboard === false) {
        return "SEU CP Leaderboard is temporarily paused by the administrator.";
      }
    }
  } catch {
    // Graceful fallback if site-config is mocked/unavailable
  }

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

export async function fetchRecentSolvedCount(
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

export async function loadCpLeaderboardFromSource(
  forceRefresh: boolean
): Promise<CpLeaderboardResponse> {
  // Always select sync candidates by stalest lastSyncedAt (nulls first) so coders outside the top 100 still get synced.
  const syncCandidates = await prisma.cpProfile.findMany({
    orderBy: [{ lastSyncedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: SYNC_BATCH_LIMIT,
  });

  if (syncCandidates.length === 0) {
    return { data: [], lastSyncedAt: null, stale: false };
  }

  const nowMs = Date.now();
  const oldestSync = syncCandidates.reduce<number | null>((min, p) => {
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
          for (let i = 0; i < syncCandidates.length; i += CHUNK_SIZE) {
            if (Date.now() + 400 >= budgetDeadlineMs) {
              throw new Error("CF_BUDGET_EXCEEDED");
            }
            const chunkHandles = syncCandidates.slice(i, i + CHUNK_SIZE).map((p) => p.handle);
            const partial = await fetchCfUserChunk(chunkHandles, budgetDeadlineMs);
            for (const [k, v] of partial) cfMap.set(k, v);
          }

          const cutoffSec = Math.floor(nowMs / 1000) - NINETY_DAYS_SEC;
          // Rotate 90-day solved refreshes evenly across sync candidates
          const batchSize = Math.min(SOLVED_BATCH_SIZE, syncCandidates.length);
          const windowIndex = Math.floor(nowMs / CACHE_TTL_MS);
          const startOffset = (windowIndex * batchSize) % syncCandidates.length;
          const solvedTargets: typeof syncCandidates = [];
          for (let idx = 0; idx < batchSize; idx++) {
            solvedTargets.push(syncCandidates[(startOffset + idx) % syncCandidates.length]);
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
          for (let i = 0; i < syncCandidates.length; i += DB_BATCH) {
            const slice = syncCandidates.slice(i, i + DB_BATCH);
            await Promise.all(
              slice.map(async (p) => {
                const cf = cfMap.get(p.handle.toLowerCase());
                if (!cf) {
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
  } else if (needsSync) {
    stale = true;
  }

  // Always read the top-ranked standings after sync so newly climbed coders outside the previous top 100 appear immediately
  const displayProfiles = await prisma.cpProfile.findMany({
    orderBy: [{ maxRating: "desc" }, { rating: "desc" }, { createdAt: "asc" }],
    take: DISPLAY_LIMIT,
  });

  const latestSyncMs = displayProfiles
    .map((p) => p.lastSyncedAt?.getTime() ?? 0)
    .reduce((a, b) => Math.max(a, b), 0);

  return {
    data: buildEntries(displayProfiles),
    lastSyncedAt: latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null,
    stale,
  };
}

export const getCachedCpLeaderboardSnapshot = unstable_cache(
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
    const [profiles, stalestProfile] = await Promise.all([
      prisma.cpProfile.findMany({
        orderBy: [{ maxRating: "desc" }, { rating: "desc" }, { createdAt: "asc" }],
        take: DISPLAY_LIMIT,
      }),
      prisma.cpProfile.findFirst({
        orderBy: [{ lastSyncedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
        select: { lastSyncedAt: true },
      }),
    ]);

    if (profiles.length === 0) {
      return { data: [], lastSyncedAt: null, stale: false, needsRefresh: false };
    }

    const nowMs = Date.now();
    const oldestSync = stalestProfile?.lastSyncedAt ? stalestProfile.lastSyncedAt.getTime() : 0;

    const needsRefresh = oldestSync === 0 || nowMs - oldestSync > CACHE_TTL_MS;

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
