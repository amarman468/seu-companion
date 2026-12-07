"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes DB cache
const NINETY_DAYS_SEC = 90 * 24 * 60 * 60;
const CHUNK_SIZE = 40;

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

async function fetchCfUserChunk(handles: string[]): Promise<Map<string, CfApiUser>> {
  const result = new Map<string, CfApiUser>();
  if (handles.length === 0) return result;

  const query = handles.map((h) => encodeURIComponent(h)).join(";");
  const res = await fetch(
    `https://codeforces.com/api/user.info?handles=${query}&checkHistoricHandles=true`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }
  );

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
    const mid = Math.floor(handles.length / 2);
    const left = await fetchCfUserChunk(handles.slice(0, mid));
    const right = await fetchCfUserChunk(handles.slice(mid));
    for (const [k, v] of left) result.set(k, v);
    for (const [k, v] of right) result.set(k, v);
    return result;
  }

  if (res.status === 429 || res.status >= 500) {
    throw new Error(`CF_BUSY_${res.status}`);
  }

  return result;
}

async function fetchRecentSolvedCount(handle: string, cutoffSec: number): Promise<number | null> {
  try {
    const res = await fetch(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=150`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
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

export async function getCpLeaderboard(options?: { forceRefresh?: boolean }): Promise<CpLeaderboardResponse> {
  try {
    const profiles = await prisma.cpProfile.findMany({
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
      Boolean(options?.forceRefresh) ||
      oldestSync === null ||
      oldestSync === 0 ||
      nowMs - oldestSync > CACHE_TTL_MS;

    let stale = false;

    if (needsSync) {
      if (options?.forceRefresh) {
        const reqHeaders = await headers();
        const clientIp = resolveClientIp(reqHeaders) || "unknown";
        const rl = await checkPersistentRateLimit(`cp-refresh:${clientIp}`, {
          maxRequests: 4,
          windowSeconds: 300,
        });
        if (!rl.success) {
          const latest = profiles
            .map((p) => p.lastSyncedAt?.getTime() ?? 0)
            .reduce((a, b) => Math.max(a, b), 0);
          return {
            data: buildEntries(profiles),
            lastSyncedAt: latest > 0 ? new Date(latest).toISOString() : null,
            stale: true,
            error: "Ratings were recently synced. Showing cached standings.",
          };
        }
      }

      try {
        const cfMap = new Map<string, CfApiUser>();
        for (let i = 0; i < profiles.length; i += CHUNK_SIZE) {
          const chunkHandles = profiles.slice(i, i + CHUNK_SIZE).map((p) => p.handle);
          const partial = await fetchCfUserChunk(chunkHandles);
          for (const [k, v] of partial) cfMap.set(k, v);
        }

        const cutoffSec = Math.floor(nowMs / 1000) - NINETY_DAYS_SEC;
        // Fetch 3-month solved activity for up to 12 profiles whose cache is stale (keeps latency & CF rate safe)
        const solvedTargets = profiles.slice(0, 12);
        const solvedMap = new Map<string, number>();
        for (const prof of solvedTargets) {
          const cf = cfMap.get(prof.handle.toLowerCase());
          const targetHandle = cf?.handle || prof.handle;
          const count = await fetchRecentSolvedCount(targetHandle, cutoffSec);
          if (count !== null) {
            solvedMap.set(prof.id, count);
          }
        }

        const syncedAt = new Date();
        await Promise.all(
          profiles.map(async (p) => {
            const cf = cfMap.get(p.handle.toLowerCase());
            if (!cf) return;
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

            // Update local object for immediate response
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
          })
        );
      } catch (syncErr) {
        console.warn("Codeforces sync fallback to cached ratings:", syncErr);
        stale = true;
      }
    }

    const latestSyncMs = profiles
      .map((p) => p.lastSyncedAt?.getTime() ?? 0)
      .reduce((a, b) => Math.max(a, b), 0);

    return {
      data: buildEntries(profiles),
      lastSyncedAt: latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null,
      stale,
    };
  } catch (err) {
    console.error("CP leaderboard error:", err);
    return { data: [], lastSyncedAt: null, stale: true, error: "Failed to load leaderboard" };
  }
}

export async function getMyCpProfile() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { data: null };
  try {
    const mine = await prisma.cpProfile.findUnique({
      where: { userId: guard.user.id },
      select: { handle: true, batch: true },
    });
    return { data: mine };
  } catch {
    return { data: null };
  }
}

export async function linkCodeforcesHandle(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: "Please sign in as an SEU student to link your Codeforces handle." };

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

  const rl = await checkPersistentRateLimit(`cp-unlink:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many requests. Please try again later." };

  try {
    await prisma.cpProfile.deleteMany({ where: { userId: guard.user.id } });
    revalidatePath("/tools/cp-leaderboard");
    return { success: true };
  } catch {
    return { error: "Failed to unlink Codeforces handle" };
  }
}
