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

function parseIpv4Octets(input: string): [number, number, number, number] | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    octets.push(n);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

function normalizeIpv6Address(raw: string): string | null {
  let addr = raw.trim();
  // Strip optional bracketed IPv6 host + port (e.g. "[2001:db8::1]:443")
  if (addr.startsWith("[")) {
    const closeIdx = addr.indexOf("]");
    if (closeIdx === -1) return null;
    const rest = addr.slice(closeIdx + 1);
    if (rest && !/^:\d{1,5}$/.test(rest)) return null;
    addr = addr.slice(1, closeIdx);
  }
  // Strip optional zone index (e.g. "fe80::1%eth0")
  const zoneIdx = addr.indexOf("%");
  if (zoneIdx !== -1) {
    addr = addr.slice(0, zoneIdx);
  }

  // Valid IPv6 must contain at least two colons
  const firstColon = addr.indexOf(":");
  if (firstColon === -1 || addr.indexOf(":", firstColon + 1) === -1) {
    return null;
  }

  const doubleColonParts = addr.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string, allowTrailingIpv4: boolean): number[] | null => {
    if (side === "") return [];
    const tokens = side.split(":");
    const groups: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (allowTrailingIpv4 && i === tokens.length - 1 && token.includes(".")) {
        const octets = parseIpv4Octets(token);
        if (!octets) return null;
        groups.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
        continue;
      }
      if (!/^[0-9a-fA-F]{1,4}$/.test(token)) return null;
      groups.push(Number.parseInt(token, 16));
    }
    return groups;
  };

  let fullGroups: number[];
  if (doubleColonParts.length === 2) {
    const [leftStr, rightStr] = doubleColonParts;
    const left = parseSide(leftStr, false);
    const right = parseSide(rightStr, true);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    fullGroups = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    const parsed = parseSide(addr, true);
    if (!parsed || parsed.length !== 8) return null;
    fullGroups = parsed;
  }

  // IPv4-mapped IPv6 (::ffff:a.b.c.d or 0:0:0:0:0:ffff:x:y) -> extract canonical IPv4
  if (
    fullGroups[0] === 0 &&
    fullGroups[1] === 0 &&
    fullGroups[2] === 0 &&
    fullGroups[3] === 0 &&
    fullGroups[4] === 0 &&
    fullGroups[5] === 0xffff
  ) {
    const hi = fullGroups[6];
    const lo = fullGroups[7];
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }

  // Normalize to canonical /64 prefix so rotating IPv6 /128 host bits cannot bypass rate limits
  const prefix = fullGroups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":");
  return `${prefix}::/64`;
}

function normalizeClientIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes(":")) {
    return normalizeIpv6Address(trimmed) ?? trimmed;
  }
  return trimmed;
}

/**
 * Extracts a client IP address from trusted proxy headers.
 * - On Vercel: uses the non-spoofable `x-vercel-forwarded-for` header.
 * - Outside Vercel: honors explicit `TRUST_PROXY_IP_HEADER` (e.g. `cf-connecting-ip`,
 *   `x-real-ip`) or `TRUST_CLOUDFLARE=1`; in production, only trusts `x-forwarded-for`
 *   when `TRUST_X_FORWARDED_FOR=1` is explicitly set.
 * - Normalizes IPv6 addresses to their canonical `/64` prefix and unwraps IPv4-mapped IPv6.
 */
export function resolveClientIp(reqHeaders: { get(name: string): string | null }): string | null {
  if (process.env.VERCEL) {
    return normalizeClientIp(
      reqHeaders.get("x-vercel-forwarded-for")?.split(",").at(-1)
    );
  }

  const configuredHeader = process.env.TRUST_PROXY_IP_HEADER?.trim().toLowerCase();
  if (configuredHeader) {
    const val = normalizeClientIp(
      reqHeaders.get(configuredHeader)?.split(",").at(-1)
    );
    if (val) return val;
  }

  const trustCf = process.env.TRUST_CLOUDFLARE?.trim().toLowerCase();
  if (trustCf === "1" || trustCf === "true") {
    const cfIp = normalizeClientIp(reqHeaders.get("cf-connecting-ip"));
    if (cfIp) return cfIp;
  }

  if (process.env.NODE_ENV === "production" && process.env.TRUST_X_FORWARDED_FOR !== "1") {
    return null;
  }

  return normalizeClientIp(reqHeaders.get("x-forwarded-for")?.split(",").at(-1));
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
