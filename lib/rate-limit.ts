/**
 * Simple in-memory rate limiter for API routes.
 * In production, replace with Redis-based rate limiting (e.g., @upstash/ratelimit).
 */

interface RateLimitEntry {
  count: number
  resetTime: number
}

const rateLimitStore = new Map<string, RateLimitEntry>()

// Clean up expired entries every 5 minutes
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of rateLimitStore) {
    if (now > entry.resetTime) {
      rateLimitStore.delete(key)
    }
  }
}, 5 * 60 * 1000)

if (typeof cleanupTimer === "object" && "unref" in cleanupTimer && typeof cleanupTimer.unref === "function") {
  cleanupTimer.unref();
}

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

export function checkRateLimit(
  identifier: string,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now()
  const entry = rateLimitStore.get(identifier)

  // If no entry or expired, create a new window
  if (!entry || now > entry.resetTime) {
    rateLimitStore.set(identifier, {
      count: 1,
      resetTime: now + options.windowSeconds * 1000,
    })
    return {
      success: true,
      remaining: options.maxRequests - 1,
      resetInSeconds: options.windowSeconds,
    }
  }

  // Increment count
  entry.count++

  if (entry.count > options.maxRequests) {
    return {
      success: false,
      remaining: 0,
      resetInSeconds: Math.ceil((entry.resetTime - now) / 1000),
    }
  }

  return {
    success: true,
    remaining: options.maxRequests - entry.count,
    resetInSeconds: Math.ceil((entry.resetTime - now) / 1000),
  }
}
