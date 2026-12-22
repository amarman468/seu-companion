import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  computeNextExpiryDate,
  getMembershipPlans,
  getPaymentChannels,
  hasActiveMembership,
  normalizeAccessCode,
  normalizeTrxId,
} from "@/lib/membership";

describe("SEU Student Pass Membership Rules", () => {
  const fixedNowMs = Date.parse("2026-12-08T12:00:00Z");
  const envKeys = [
    "NEXT_PUBLIC_PLAN_SEMESTER_BDT",
    "NEXT_PUBLIC_PLAN_LIFETIME_BDT",
    "NEXT_PUBLIC_BKASH_NUMBER",
    "NEXT_PUBLIC_NAGAD_NUMBER",
  ] as const;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("always allows ADMIN and DRIVER roles regardless of membershipStatus", () => {
    expect(hasActiveMembership("ADMIN", "UNPAID", null, fixedNowMs)).toBe(true);
    expect(hasActiveMembership("ADMIN", "EXPIRED", new Date(fixedNowMs - 1000), fixedNowMs)).toBe(true);
    expect(hasActiveMembership("DRIVER", "UNPAID", null, fixedNowMs)).toBe(true);
  });

  it("allows STUDENT only when ACTIVE and unexpired (or lifetime)", () => {
    expect(hasActiveMembership("STUDENT", "UNPAID", null, fixedNowMs)).toBe(false);
    expect(hasActiveMembership("STUDENT", "PENDING", null, fixedNowMs)).toBe(false);
    expect(hasActiveMembership("STUDENT", "EXPIRED", null, fixedNowMs)).toBe(false);

    // Lifetime active pass (null expiry)
    expect(hasActiveMembership("STUDENT", "ACTIVE", null, fixedNowMs)).toBe(true);

    // Future expiry Date and ISO string
    const future = new Date(fixedNowMs + 86_400_000);
    expect(hasActiveMembership("STUDENT", "ACTIVE", future, fixedNowMs)).toBe(true);
    expect(hasActiveMembership("STUDENT", "ACTIVE", future.toISOString(), fixedNowMs)).toBe(true);

    // Past expiry date
    const past = new Date(fixedNowMs - 1000);
    expect(hasActiveMembership("STUDENT", "ACTIVE", past, fixedNowMs)).toBe(false);
    expect(hasActiveMembership("STUDENT", "ACTIVE", "invalid-date", fixedNowMs)).toBe(false);
  });

  it("extends active semester passes without losing remaining days and handles lifetime", () => {
    const now = new Date("2026-12-08T00:00:00Z");
    const tenDaysLeft = new Date(now.getTime() + 10 * 86_400_000);

    // Lifetime returns null
    expect(computeNextExpiryDate(tenDaysLeft, null, now)).toBeNull();

    // Active user renewing early keeps remaining 10 days + 120 new days = 130 days
    const extended = computeNextExpiryDate(tenDaysLeft, 120, now);
    expect(extended).not.toBeNull();
    expect(Math.round((extended!.getTime() - now.getTime()) / 86_400_000)).toBe(130);

    // Expired user gets 120 days starting from now
    const expired = new Date(now.getTime() - 5 * 86_400_000);
    const fresh = computeNextExpiryDate(expired, 120, now);
    expect(Math.round((fresh!.getTime() - now.getTime()) / 86_400_000)).toBe(120);
  });

  it("normalizes TrxID and Access Codes cleanly and exposes default plan prices", () => {
    expect(normalizeTrxId("  bhg 7k9-2x  ")).toBe("BHG7K9-2X");
    expect(normalizeAccessCode(" seu-cse 52 ")).toBe("SEU-CSE52");

    const plans = getMembershipPlans();
    expect(plans.SEMESTER.priceBdt).toBe(99);
    expect(plans.SEMESTER.durationDays).toBe(120);
    expect(plans.LIFETIME.priceBdt).toBe(399);
    expect(plans.LIFETIME.durationDays).toBeNull();

    const channels = getPaymentChannels();
    expect(channels.bkashNumber).toBe("01608340628");
  });
});
