import crypto from "crypto";

const DEFAULT_TOKEN_TTL_MS = 18 * 60 * 60 * 1000; // 18 hours

function getDriverSecret(): Buffer {
  if (process.env.DRIVER_TOKEN_SECRET) {
    return Buffer.from(process.env.DRIVER_TOKEN_SECRET, "utf8");
  }

  const fallbackSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (fallbackSecret) {
    // Domain-separate fallback key so NextAuth's raw secret is never reused directly.
    return crypto
      .createHmac("sha256", fallbackSecret)
      .update("seu-companion-driver-token-v1")
      .digest();
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("DRIVER_TOKEN_SECRET (or NEXTAUTH_SECRET) must be configured in production");
  }

  return Buffer.from("seu-companion-dev-only-driver-secret", "utf8");
}

function computeHmac(
  sessionId: string,
  routeId: string,
  expiresAt: number,
  driverId: string = ""
): string {
  const payload = JSON.stringify(["v1", sessionId, routeId, expiresAt, driverId]);
  return crypto.createHmac("sha256", getDriverSecret()).update(payload).digest("hex");
}

export function signDriverToken(
  sessionId: string,
  routeId: string,
  ttlMs: number = DEFAULT_TOKEN_TTL_MS,
  driverId: string = ""
): string {
  const expiresAt = Date.now() + ttlMs;
  const sig = computeHmac(sessionId, routeId, expiresAt, driverId);
  return `${expiresAt}.${sig}`;
}

export function verifyDriverToken(
  sessionId: string,
  routeId: string,
  token: string,
  driverId: string = ""
): boolean {
  if (!sessionId || !routeId || !token) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const expiresStr = token.slice(0, dotIdx);
  const sigHex = token.slice(dotIdx + 1);

  if (!/^\d+$/.test(expiresStr) || !/^[0-9a-f]{64}$/i.test(sigHex)) {
    return false;
  }

  const expiresAt = Number(expiresStr);
  if (!Number.isSafeInteger(expiresAt) || Date.now() > expiresAt) {
    return false;
  }

  try {
    const expected = computeHmac(sessionId, routeId, expiresAt, driverId);
    const tokenBuf = Buffer.from(sigHex, "hex");
    const expectedBuf = Buffer.from(expected, "hex");
    if (tokenBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(tokenBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function verifyDriverPin(inputPin: string, configuredPin: string): boolean {
  if (!inputPin || !configuredPin) return false;
  const a = crypto.createHash("sha256").update(inputPin).digest();
  const b = crypto.createHash("sha256").update(configuredPin).digest();
  return crypto.timingSafeEqual(a, b);
}
