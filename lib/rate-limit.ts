import "server-only";
import crypto from "crypto";
import prisma from "@/lib/prisma";

/**
 * Shared rate limiter for authenticated and public server operations.
 * Persistent PostgreSQL buckets are atomic and shared across app instances.
 */

interface RateLimitOptions {
  /** Maximum number of requests allowed in the window */
  maxRequests: number;
  /** Time window in seconds */
  windowSeconds: number;
}

interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetInSeconds: number;
}

function normalizeRateLimitKey(identifier: string): string {
  if (identifier.length <= 200) return identifier;
  const hash = crypto.createHash("sha256").update(identifier).digest("hex");
  return `${identifier.slice(0, 120)}:${hash}`;
}

/**
 * Extracts a client IP address from trusted proxy headers.
 * - On Vercel: uses the non-spoofable `x-vercel-forwarded-for` header.
 * - Outside Vercel: honors explicit `TRUST_PROXY_IP_HEADER` (e.g. `cf-connecting-ip`,
 *   `x-real-ip`) or `TRUST_CLOUDFLARE=1`; in production, only trusts `x-forwarded-for`
 *   when `TRUST_X_FORWARDED_FOR=1` is explicitly set.
 */
export function resolveClientIp(reqHeaders: { get(name: string): string | null }): string | null {
  if (process.env.VERCEL) {
    return reqHeaders.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim() || null;
  }

  const configuredHeader = process.env.TRUST_PROXY_IP_HEADER?.trim().toLowerCase();
  if (configuredHeader) {
    const val = reqHeaders.get(configuredHeader)?.split(",").at(-1)?.trim();
    if (val) return val;
  }

  const trustCf = process.env.TRUST_CLOUDFLARE?.trim().toLowerCase();
  if (trustCf === "1" || trustCf === "true") {
    const cfIp = reqHeaders.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }

  if (process.env.NODE_ENV === "production" && process.env.TRUST_X_FORWARDED_FOR !== "1") {
    return null;
  }

  return reqHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}

/** Atomic database-backed limiter shared across serverless instances. Fail closed on DB errors. */
export async function checkPersistentRateLimit(
  identifier: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const key = normalizeRateLimitKey(identifier);
  let bucket: { count: number; resetInSeconds: number };
  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; resetInSeconds: number }>>`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "updatedAt")
      VALUES (${key}, 1, NOW() + (${options.windowSeconds} * INTERVAL '1 second'), NOW())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" <= NOW() THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" <= NOW()
            THEN NOW() + (${options.windowSeconds} * INTERVAL '1 second')
          ELSE "RateLimitBucket"."resetAt"
        END,
        "updatedAt" = NOW()
      RETURNING "count", GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("resetAt" - NOW()))))::int AS "resetInSeconds"
    `;
    bucket = rows[0];
  } catch (error) {
    console.error("Distributed rate limiter unavailable:", error);
    return { success: false, remaining: 0, resetInSeconds: options.windowSeconds };
  }

  // Opportunistically prune a bounded batch of expired rows in an isolated try/catch
  // so cleanup lock contention can never reject an already-allowed request.
  if (Math.random() < 0.01) {
    try {
      await prisma.$executeRaw`
        DELETE FROM "RateLimitBucket"
        WHERE "key" IN (
          SELECT "key" FROM "RateLimitBucket" WHERE "resetAt" < NOW() LIMIT 500
        )
      `;
    } catch (cleanupError) {
      console.warn("Rate limit bucket cleanup skipped:", cleanupError);
    }
  }

  return {
    success: bucket.count <= options.maxRequests,
    remaining: Math.max(0, options.maxRequests - bucket.count),
    resetInSeconds: bucket.resetInSeconds,
  };
}
