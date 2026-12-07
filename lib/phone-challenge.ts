import crypto from "node:crypto";

const CHALLENGE_TTL_MS = 3 * 60 * 1000; // 3 minutes

function getChallengeSecret(): string {
  const secret =
    process.env.DRIVER_TOKEN_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing AUTH_SECRET / NEXTAUTH_SECRET for phone challenge signing");
  }
  return "seu-companion-dev-phone-challenge-secret";
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getChallengeSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return "••••••";
  const prefix = digits.slice(0, 3);
  const suffix = digits.slice(-2);
  return `${prefix}••-••••${suffix}`;
}

export interface SignedPhoneChallenge {
  question: string;
  token: string;
}

export function generatePhoneChallenge(donorId: string, nowMs = Date.now()): SignedPhoneChallenge {
  const a = crypto.randomInt(3, 15);
  const b = crypto.randomInt(2, 12);
  const useSub = crypto.randomInt(0, 2) === 1 && a > b;
  const answer = useSub ? a - b : a + b;
  const question = useSub ? `${a} - ${b}` : `${a} + ${b}`;

  const payload = {
    d: donorId,
    a: answer,
    e: nowMs + CHALLENGE_TTL_MS,
    n: crypto.randomBytes(6).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);

  return {
    question,
    token: `${payloadB64}.${sig}`,
  };
}

export function verifyPhoneChallenge(
  donorId: string,
  token: string,
  submittedAnswer: number,
  nowMs = Date.now()
): { ok: true } | { ok: false; error: string } {
  if (!token || typeof token !== "string" || !Number.isInteger(submittedAnswer)) {
    return { ok: false, error: "Invalid verification input." };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid verification token." };
  }

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { ok: false, error: "Verification token tampered or invalid." };
  }

  let parsed: { d?: string; a?: number; e?: number };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { ok: false, error: "Malformed verification token." };
  }

  if (parsed.d !== donorId) {
    return { ok: false, error: "Verification token does not match this donor." };
  }

  if (typeof parsed.e !== "number" || nowMs > parsed.e) {
    return { ok: false, error: "Verification expired. Please try a fresh question." };
  }

  if (parsed.a !== submittedAnswer) {
    return { ok: false, error: "Incorrect answer. Please try again." };
  }

  return { ok: true };
}
