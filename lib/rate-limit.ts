import "server-only";
import prisma from "@/lib/prisma";

/**
 * Shared rate limiter for authenticated and public server operations.
 * Persistent PostgreSQL buckets are atomic and shared across app instances.
 */

interface RateLimitOptions {
  /** Maximum number of requests allowed in the window */
  maxRequests: number
  /** Time window in seconds */
  windowSeconds: number
}

interface RateLimitResult {
  success: boolean
  remaining: number
  resetInSeconds: number
}

/** Atomic database-backed limiter shared across serverless instances. Fail closed on DB errors. */
export async function checkPersistentRateLimit(
  identifier: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const key = identifier.slice(0, 240);
  try {
    const [bucket] = await prisma.$queryRaw<Array<{ count: number; resetInSeconds: number }>>`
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

    // Opportunistically prune expired rows without adding a cleanup request to every call.
    if (Math.random() < 0.01) {
      await prisma.$executeRaw`DELETE FROM "RateLimitBucket" WHERE "resetAt" < NOW()`;
    }

    return {
      success: bucket.count <= options.maxRequests,
      remaining: Math.max(0, options.maxRequests - bucket.count),
      resetInSeconds: bucket.resetInSeconds,
    };
  } catch (error) {
    console.error("Distributed rate limiter unavailable:", error);
    return { success: false, remaining: 0, resetInSeconds: options.windowSeconds };
  }
}
