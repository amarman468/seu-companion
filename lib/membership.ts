export type PlanCode = "SEMESTER" | "LIFETIME";

export interface MembershipPlan {
  code: PlanCode;
  name: string;
  badge: string;
  priceBdt: number;
  durationDays: number | null; // null = lifetime
  durationLabel: string;
  description: string;
}

export interface PaymentChannels {
  bkashNumber: string;
  bkashType: string;
  nagadNumber: string;
  nagadType: string;
  supportWhatsapp: string;
  supportEmail: string;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 && n <= 100_000 ? n : fallback;
}

export function getMembershipPlans(): Record<PlanCode, MembershipPlan> {
  const semesterPrice = parsePositiveInt(process.env.NEXT_PUBLIC_PLAN_SEMESTER_BDT, 99);
  const lifetimePrice = parsePositiveInt(process.env.NEXT_PUBLIC_PLAN_LIFETIME_BDT, 399);

  return {
    SEMESTER: {
      code: "SEMESTER",
      name: "Semester Pass",
      badge: "Most Popular",
      priceBdt: semesterPrice,
      durationDays: 120,
      durationLabel: "120 days (1 full SEU semester)",
      description: "Full Dashboard, AI Study Studio, UMS OCR, Exam Routine & Resume Builder for one semester.",
    },
    LIFETIME: {
      code: "LIFETIME",
      name: "Lifetime SEU Pass",
      badge: "Best Value",
      priceBdt: lifetimePrice,
      durationDays: null,
      durationLabel: "One-time payment · Never expires",
      description: "Pay once and unlock every Dashboard studio, AI tool, and future update through graduation.",
    },
  };
}

export function getPaymentChannels(): PaymentChannels {
  return {
    bkashNumber: (process.env.NEXT_PUBLIC_BKASH_NUMBER || "01608340628").trim(),
    bkashType: (process.env.NEXT_PUBLIC_BKASH_TYPE || "Personal").trim() || "Personal",
    nagadNumber: (process.env.NEXT_PUBLIC_NAGAD_NUMBER || "").trim(),
    nagadType: (process.env.NEXT_PUBLIC_NAGAD_TYPE || "Personal").trim() || "Personal",
    supportWhatsapp: (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").trim(),
    supportEmail: (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "").trim(),
  };
}

/**
 * Pure membership entitlement check shared across JWT callbacks, route guards,
 * Server Actions, and unit tests.
 */
export function hasActiveMembership(
  role?: string | null,
  membershipStatus?: string | null,
  membershipExpiresAt?: Date | string | null,
  nowMs: number = Date.now()
): boolean {
  if (role === "ADMIN" || role === "DRIVER") {
    return true;
  }
  if (membershipStatus !== "ACTIVE") {
    return false;
  }
  if (!membershipExpiresAt) {
    return true;
  }
  const expiresMs =
    membershipExpiresAt instanceof Date
      ? membershipExpiresAt.getTime()
      : Date.parse(membershipExpiresAt);
  if (Number.isNaN(expiresMs)) {
    return false;
  }
  return expiresMs > nowMs;
}

/**
 * Computes the next membership expiry timestamp when approving a payment or code.
 * If renewing an already active semester pass, extends from the existing expiry so
 * students never lose remaining days.
 */
export function computeNextExpiryDate(
  currentExpiresAt: Date | null | undefined,
  durationDays: number | null | undefined,
  now: Date = new Date()
): Date | null {
  if (durationDays === null || durationDays === undefined) {
    return null;
  }
  const safeDays = Math.max(1, Math.min(3650, Math.floor(durationDays)));
  const baseMs =
    currentExpiresAt && currentExpiresAt.getTime() > now.getTime()
      ? currentExpiresAt.getTime()
      : now.getTime();
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000);
}

/**
 * Computes the complimentary 1st-semester expiry date granted once to brand-new
 * student accounts signing up with their official `id@seu.edu.bd` email.
 */
export function computeFreeFirstSemesterExpiry(
  semesterDurationDays: number = 120,
  now: Date = new Date()
): Date {
  const safeDays =
    Number.isFinite(semesterDurationDays) && semesterDurationDays >= 1
      ? Math.min(365, Math.floor(semesterDurationDays))
      : 120;
  return new Date(now.getTime() + safeDays * 24 * 60 * 60 * 1000);
}

export function normalizeTrxId(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function normalizeAccessCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}
