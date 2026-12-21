import { describe, it, expect } from "vitest";
import {
  generatePhoneChallenge,
  verifyPhoneChallenge,
  maskPhoneNumber,
} from "@/lib/phone-challenge";

function evalSimpleMath(question: string): number {
  const add = question.match(/^(\d+)\s*\+\s*(\d+)$/);
  if (add) return Number(add[1]) + Number(add[2]);
  const sub = question.match(/^(\d+)\s*-\s*(\d+)$/);
  if (sub) return Number(sub[1]) - Number(sub[2]);
  throw new Error(`Unexpected question format: ${question}`);
}

describe("maskPhoneNumber", () => {
  it("masks middle digits while keeping prefix and last two digits", () => {
    expect(maskPhoneNumber("+8801711223389")).toBe("880••-••••89");
    expect(maskPhoneNumber("01711-223389")).toBe("017••-••••89");
  });

  it("handles short/malformed strings safely", () => {
    expect(maskPhoneNumber("123")).toBe("••••••");
  });
});

describe("server-signed phone challenge", () => {
  it("accepts a valid solution for the matching donor within TTL and omits answer from payload", () => {
    const now = 1_700_000_000_000;
    const ch = generatePhoneChallenge("donor-abc", now);
    const decodedPayload = JSON.parse(
      Buffer.from(ch.token.split(".")[0], "base64url").toString("utf8")
    );
    expect(decodedPayload).not.toHaveProperty("a");
    expect(typeof decodedPayload.n).toBe("string");

    const answer = evalSimpleMath(ch.question);
    const res = verifyPhoneChallenge("donor-abc", ch.token, answer, now + 10_000);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.nonce).toBe(decodedPayload.n);
    }
  });

  it("rejects an incorrect answer", () => {
    const now = 1_700_000_000_000;
    const ch = generatePhoneChallenge("donor-abc", now);
    const answer = evalSimpleMath(ch.question);
    const res = verifyPhoneChallenge("donor-abc", ch.token, answer + 1, now + 5_000);
    expect(res.ok).toBe(false);
  });

  it("rejects token reused for a different donor ID", () => {
    const now = 1_700_000_000_000;
    const ch = generatePhoneChallenge("donor-abc", now);
    const answer = evalSimpleMath(ch.question);
    const res = verifyPhoneChallenge("donor-xyz", ch.token, answer, now + 5_000);
    expect(res.ok).toBe(false);
  });

  it("rejects an expired token after 3 minutes", () => {
    const now = 1_700_000_000_000;
    const ch = generatePhoneChallenge("donor-abc", now);
    const answer = evalSimpleMath(ch.question);
    const res = verifyPhoneChallenge("donor-abc", ch.token, answer, now + 4 * 60 * 1000);
    expect(res.ok).toBe(false);
  });

  it("rejects a tampered token signature", () => {
    const now = 1_700_000_000_000;
    const ch = generatePhoneChallenge("donor-abc", now);
    const answer = evalSimpleMath(ch.question);
    const tampered = `${ch.token.slice(0, -2)}AA`;
    const res = verifyPhoneChallenge("donor-abc", tampered, answer, now + 1_000);
    expect(res.ok).toBe(false);
  });
});
