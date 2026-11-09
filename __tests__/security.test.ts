import { describe, it, expect } from "vitest";
import { signDriverToken, verifyDriverToken } from "@/lib/driver-auth";
import { checkRateLimit } from "@/lib/rate-limit";

describe("Driver HMAC Authentication", () => {
  it("generates a valid reproducible HMAC token for a driver session", () => {
    const sessionId = "session_test_123";
    const routeId = "route_1_uttara";
    const token = signDriverToken(sessionId, routeId);

    expect(typeof token).toBe("string");
    expect(token.length).toBe(64); // 256-bit SHA256 hex string

    // Should verify successfully
    expect(verifyDriverToken(sessionId, routeId, token)).toBe(true);
  });

  it("rejects invalid, forged, or mismatched tokens", () => {
    const sessionId = "session_test_123";
    const routeId = "route_1_uttara";
    const token = signDriverToken(sessionId, routeId);

    // Mismatched route
    expect(verifyDriverToken(sessionId, "route_2_mirpur", token)).toBe(false);

    // Mismatched session
    expect(verifyDriverToken("session_different", routeId, token)).toBe(false);

    // Forged token
    expect(verifyDriverToken(sessionId, routeId, "0000000000000000000000000000000000000000000000000000000000000000")).toBe(false);
    expect(verifyDriverToken(sessionId, routeId, "invalid-hex-token")).toBe(false);
  });
});

describe("In-Memory Rate Limiter", () => {
  it("permits requests within limits and blocks when threshold exceeded", () => {
    const testId = `test-user-${Date.now()}`;
    const options = { maxRequests: 3, windowSeconds: 10 };

    const req1 = checkRateLimit(testId, options);
    expect(req1.success).toBe(true);
    expect(req1.remaining).toBe(2);

    const req2 = checkRateLimit(testId, options);
    expect(req2.success).toBe(true);
    expect(req2.remaining).toBe(1);

    const req3 = checkRateLimit(testId, options);
    expect(req3.success).toBe(true);
    expect(req3.remaining).toBe(0);

    // 4th request must be rejected
    const req4 = checkRateLimit(testId, options);
    expect(req4.success).toBe(false);
    expect(req4.remaining).toBe(0);
    expect(req4.resetInSeconds).toBeGreaterThan(0);
  });
});

