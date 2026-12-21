import crypto from "node:crypto";

const CHALLENGE_TTL_MS = 3 * 60 * 1000; // 3 minutes

function getChallengeKey(): Buffer {
  const secret =
    process.env.DRIVER_TOKEN_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;
  if (secret && secret.length >= 16) {
    // Domain-separate key so Auth/Driver secrets are never reused raw for math challenges.
    return crypto
      .createHmac("sha256", secret)
      .update("seu-companion-phone-challenge-v1")
      .digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing AUTH_SECRET / NEXTAUTH_SECRET for phone challenge signing");
  }
  return crypto
    .createHmac("sha256", "seu-companion-dev-phone-challenge-secret")
    .update("seu-companion-phone-challenge-v1")
    .digest();
}

function signPayloadWithAnswer(payloadB64: string, answer: number): string {
  return crypto
    .createHmac("sha256", getChallengeKey())
    .update(`${payloadB64}:${answer}`)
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

  // Never include the answer in the base64 payload; bind it cryptographically into the HMAC.
  const payload = {
    d: donorId,
    e: nowMs + CHALLENGE_TTL_MS,
    n: crypto.randomBytes(8).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayloadWithAnswer(payloadB64, answer);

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
): { ok: true; nonce: string } | { ok: false; error: string } {
  if (!token || typeof token !== "string" || !Number.isInteger(submittedAnswer)) {
    return { ok: false, error: "Invalid verification input." };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid verification token." };
  }

  const [payloadB64, sig] = parts;

  let parsed: { d?: string; e?: number; n?: string };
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

  if (typeof parsed.n !== "string" || parsed.n.length < 8) {
    return { ok: false, error: "Malformed verification nonce." };
  }

  const expectedSig = signPayloadWithAnswer(payloadB64, submittedAnswer);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { ok: false, error: "Incorrect answer or invalid verification token. Please try again." };
  }

  return { ok: true, nonce: parsed.n };
}
