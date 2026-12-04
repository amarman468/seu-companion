import crypto from "crypto";

const DEFAULT_TOKEN_TTL_MS = 18 * 60 * 60 * 1000; // 18 hours

function getDriverSecret(): string {
  const configured =
    process.env.DRIVER_TOKEN_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;

  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error("DRIVER_TOKEN_SECRET (or NEXTAUTH_SECRET) must be configured in production");
  }

  return "seu-companion-dev-only-driver-secret";
}

function computeHmac(sessionId: string, routeId: string, expiresAt: number): string {
  return crypto
    .createHmac("sha256", getDriverSecret())
    .update(`${sessionId}:${routeId}:${expiresAt}`)
    .digest("hex");
}

export function signDriverToken(
  sessionId: string,
  routeId: string,
  ttlMs: number = DEFAULT_TOKEN_TTL_MS
): string {
  const expiresAt = Date.now() + ttlMs;
  const sig = computeHmac(sessionId, routeId, expiresAt);
  return `${expiresAt}.${sig}`;
}

export function verifyDriverToken(sessionId: string, routeId: string, token: string): boolean {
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
    const expected = computeHmac(sessionId, routeId, expiresAt);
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
