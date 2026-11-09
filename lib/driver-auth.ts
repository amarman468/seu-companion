import crypto from "crypto";

const DRIVER_SECRET = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "seu-companion-driver-secret-fallback";

export function signDriverToken(sessionId: string, routeId: string): string {
  return crypto.createHmac("sha256", DRIVER_SECRET).update(`${sessionId}:${routeId}`).digest("hex");
}

export function verifyDriverToken(sessionId: string, routeId: string, token: string): boolean {
  if (!sessionId || !routeId || !token) return false;
  const expected = signDriverToken(sessionId, routeId);
  try {
    const tokenBuf = Buffer.from(token, "hex");
    const expectedBuf = Buffer.from(expected, "hex");
    if (tokenBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(tokenBuf, expectedBuf);
  } catch {
    return false;
  }
}

