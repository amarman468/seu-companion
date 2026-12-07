"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { z } from "zod";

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
  profileUrl: string;
}

interface CfApiUser {
  handle: string;
  rating?: number;
  maxRating?: number;
  rank?: string;
  titlePhoto?: string;
}

export async function getCpLeaderboard(): Promise<{
  data: CfLeaderboardEntry[];
  error?: string;
}> {
  try {
    const profiles = await prisma.cpProfile.findMany({
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    if (profiles.length === 0) {
      return { data: [] };
    }

    const handlesParam = profiles.map((p) => encodeURIComponent(p.handle)).join(";");
    const cfMap = new Map<string, CfApiUser>();

    try {
      const res = await fetch(`https://codeforces.com/api/user.info?handles=${handlesParam}`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as { status: string; result?: CfApiUser[] };
        if (json.status === "OK" && Array.isArray(json.result)) {
          for (const u of json.result) {
            cfMap.set(u.handle.toLowerCase(), u);
          }
        }
      }
    } catch {
      // Graceful fallback if Codeforces API is temporarily unreachable
    }

    const enriched = profiles
      .map((p) => {
        const cf = cfMap.get(p.handle.toLowerCase());
        return {
          rank: 0,
          handle: cf?.handle || p.handle,
          displayName: p.displayName,
          batch: p.batch,
          rating: cf?.rating ?? 0,
          maxRating: cf?.maxRating ?? cf?.rating ?? 0,
          cfRank: cf?.rank || "unrated",
          avatar: cf?.titlePhoto || null,
          profileUrl: `https://codeforces.com/profile/${encodeURIComponent(cf?.handle || p.handle)}`,
        };
      })
      .sort((a, b) => b.maxRating - a.maxRating || b.rating - a.rating)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return { data: enriched };
  } catch (err) {
    console.error("CP leaderboard error:", err);
    return { data: [], error: "Failed to load leaderboard" };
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

  // Verify the handle exists on Codeforces before saving
  let canonicalHandle = parsed.data.handle;
  try {
    const verifyRes = await fetch(
      `https://codeforces.com/api/user.info?handles=${encodeURIComponent(parsed.data.handle)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
      status?: string;
      result?: CfApiUser[];
    };
    if (!verifyRes.ok || verifyJson.status !== "OK" || !verifyJson.result?.[0]) {
      return { error: `Codeforces handle "${parsed.data.handle}" was not found.` };
    }
    canonicalHandle = verifyJson.result[0].handle;
  } catch {
    return { error: "Could not reach Codeforces API to verify handle. Try again shortly." };
  }

  try {
    await prisma.cpProfile.upsert({
      where: { userId: guard.user.id },
      update: {
        handle: canonicalHandle,
        displayName: guard.user.name,
        batch: parsed.data.batch || null,
      },
      create: {
        userId: guard.user.id,
        handle: canonicalHandle,
        displayName: guard.user.name,
        batch: parsed.data.batch || null,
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
