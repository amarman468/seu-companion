"use server";

import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { requireStudentOrAdminAllowUnpaid } from "@/lib/auth-guards";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import {
  assertPageWritable,
  getLiveAppSettings,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import {
  generatePhoneChallenge,
  maskPhoneNumber,
  verifyPhoneChallenge,
} from "@/lib/phone-challenge";
import { headers } from "next/headers";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { getDhakaIsoDate } from "@/lib/timezone";
import { z } from "zod";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const donorSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  bloodGroup: z.enum(BLOOD_GROUPS),
  phone: z
    .string()
    .trim()
    .refine(
      (raw) => {
        if (!/^[+\d][\d\s-]{7,19}$/.test(raw)) return false;
        const compact = raw.replace(/[\s-]/g, "");
        return /^(?:\+?880|0)1[3-9]\d{8}$/.test(compact) || /^\+?\d{10,15}$/.test(compact);
      },
      { message: "Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX)" }
    ),
  department: z.string().trim().max(20).optional(),
  batch: z.string().trim().max(20).optional(),
  lastDonateDate: z.string().optional(),
  isAvailable: z.boolean().default(true),
});

const revealSchema = z.object({
  donorId: z.string().trim().min(5).max(64),
  token: z.string().trim().min(10).max(512),
  answer: z.number().int().min(-100).max(200),
});

export interface PublicBloodDonor {
  id: string;
  name: string;
  bloodGroup: string;
  maskedPhone: string;
  department: string | null;
  batch: string | null;
  lastDonateDate: string | null;
  isAvailable: boolean;
  isEligibleByDate: boolean;
}

function isEligibleByLastDonationIso(lastDateIso: string | null): boolean {
  if (!lastDateIso) return true;
  const parsedMs = Date.parse(`${lastDateIso}T00:00:00Z`);
  if (Number.isNaN(parsedMs)) return true;
  const daysSince = (Date.now() - parsedMs) / (1000 * 60 * 60 * 24);
  return daysSince >= 90; // Standard 90-day donation interval
}

const getCachedPublicBloodDonors = unstable_cache(
  async () => {
    const donors = await prisma.bloodDonor.findMany({
      orderBy: [{ isAvailable: "desc" }, { updatedAt: "desc" }],
      take: 250,
    });

    // Only masked phone numbers and ISO date strings are ever cached.
    return donors.map((d) => ({
      id: d.id,
      name: d.name,
      bloodGroup: d.bloodGroup,
      maskedPhone: maskPhoneNumber(d.phone),
      department: d.department,
      batch: d.batch,
      lastDonateDate: d.lastDonateDate ? d.lastDonateDate.toISOString().slice(0, 10) : null,
      isAvailable: d.isAvailable,
    }));
  },
  ["public-blood-donors-v1"],
  { tags: [CACHE_TAGS.bloodDonors], revalidate: 120 }
);

function parseStrictDonationDate(raw?: string): { ok: true; date: Date | null } | { ok: false; error: string } {
  const trimmed = raw?.trim();
  if (!trimmed) return { ok: true, date: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { ok: false, error: "Invalid date format (expected YYYY-MM-DD)" };
  }
  const [y, m, d] = trimmed.split("-").map(Number);
  const candidate = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(candidate.getTime()) ||
    candidate.getUTCFullYear() !== y ||
    candidate.getUTCMonth() !== m - 1 ||
    candidate.getUTCDate() !== d
  ) {
    return { ok: false, error: "Invalid calendar date" };
  }
  if (trimmed > getDhakaIsoDate()) {
    return { ok: false, error: "Last donation date cannot be in the future" };
  }
  if (y < 1990) {
    return { ok: false, error: "Please enter a valid recent donation year" };
  }
  return { ok: true, date: candidate };
}

async function resolveLivePublicRole(): Promise<string | null> {
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, isBanned: true },
    });
    if (!dbUser || dbUser.isBanned) return null;
    return dbUser.role;
  } catch {
    return null;
  }
}

async function checkBloodDonorsPublicAccess(): Promise<string | null> {
  const role = await resolveLivePublicRole();
  if (role === "ADMIN") return null;

  try {
    if (typeof getLiveAppSettings === "function") {
      const settings = await getLiveAppSettings();
      if (settings?.maintenanceMode) {
        return (
          settings.maintenanceMessage ||
          "SEU Companion is undergoing scheduled maintenance. Please check back shortly."
        );
      }
      if (settings?.features?.bloodDonors === false) {
        return "SEU Blood Donor Directory is temporarily paused by the administrator.";
      }
    }
  } catch {
    // Graceful fallback if site-config is mocked/unavailable
  }

  return null;
}

/**
 * Returns public donor cards WITHOUT raw phone numbers (masked server-side).
 * Raw phones are only ever delivered via `revealDonorPhone` after passing a
 * server-signed math challenge + persistent IP rate limit.
 */
export async function getBloodDonors() {
  const accessErr = await checkBloodDonorsPublicAccess();
  if (accessErr) {
    return { error: accessErr, data: [] as PublicBloodDonor[] };
  }

  try {
    const cached = await getCachedPublicBloodDonors();
    const formatted: PublicBloodDonor[] = cached.map((d) => ({
      ...d,
      isEligibleByDate: isEligibleByLastDonationIso(d.lastDonateDate),
    }));

    return { data: formatted };
  } catch (err) {
    console.error("Failed to fetch blood donors:", err);
    return { error: "Failed to load blood donors", data: [] as PublicBloodDonor[] };
  }
}

export async function createPhoneChallenge(donorId: string) {
  const accessErr = await checkBloodDonorsPublicAccess();
  if (accessErr) {
    return { error: accessErr };
  }

  if (!donorId || typeof donorId !== "string" || donorId.length > 64) {
    return { error: "Invalid donor identifier" };
  }
  const reqHeaders = await headers();
  const clientIp = resolveClientIp(reqHeaders) || "unknown";
  const rl = await checkPersistentRateLimit(`blood-challenge:${clientIp}`, {
    maxRequests: 30,
    windowSeconds: 900,
  });
  if (!rl.success) {
    return { error: "Too many verification requests. Please try again in a few minutes." };
  }

  try {
    const challenge = generatePhoneChallenge(donorId);
    return { question: challenge.question, token: challenge.token };
  } catch (err) {
    console.error("Failed to create phone verification challenge:", err);
    return { error: "Verification service is temporarily unavailable." };
  }
}

export async function revealDonorPhone(raw: unknown): Promise<{
  phone?: string;
  error?: string;
  retryable?: boolean;
}> {
  const accessErr = await checkBloodDonorsPublicAccess();
  if (accessErr) {
    return { error: accessErr, retryable: false };
  }

  const parsed = revealSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: "Invalid verification submission.", retryable: true };
  }

  const reqHeaders = await headers();
  const clientIp = resolveClientIp(reqHeaders) || "unknown";
  const rl = await checkPersistentRateLimit(`blood-reveal:${clientIp}`, {
    maxRequests: 10,
    windowSeconds: 900,
  });
  if (!rl.success) {
    return {
      error: `Reveal limit reached for privacy protection. Try again in ${Math.ceil(rl.resetInSeconds / 60)} min.`,
      retryable: false,
    };
  }

  let check: { ok: true; nonce: string } | { ok: false; error: string };
  try {
    check = verifyPhoneChallenge(parsed.data.donorId, parsed.data.token, parsed.data.answer);
  } catch (err) {
    console.error("Phone verification service error:", err);
    return { error: "Verification service is temporarily unavailable.", retryable: false };
  }
  if (!check.ok) {
    return { error: check.error, retryable: true };
  }

  // Enforce single-use nonce to block token replay within the 3-minute TTL
  const nonceBurn = await checkPersistentRateLimit(`blood-nonce:${check.nonce}`, {
    maxRequests: 1,
    windowSeconds: 185,
  });
  if (!nonceBurn.success) {
    return {
      error: "Verification token already used. Please solve a fresh question.",
      retryable: true,
    };
  }

  try {
    const donor = await prisma.bloodDonor.findUnique({
      where: { id: parsed.data.donorId },
      select: { phone: true, isAvailable: true, lastDonateDate: true },
    });
    if (!donor) {
      return { error: "Donor profile no longer exists.", retryable: false };
    }
    if (!donor.isAvailable) {
      return { error: "This donor is currently unavailable.", retryable: false };
    }
    const lastDonateIso = donor.lastDonateDate
      ? donor.lastDonateDate.toISOString().slice(0, 10)
      : null;
    if (!isEligibleByLastDonationIso(lastDonateIso)) {
      return {
        error: "This donor is within their 90-day post-donation recovery period.",
        retryable: false,
      };
    }
    return { phone: donor.phone };
  } catch (err) {
    console.error("Reveal phone error:", err);
    return { error: "Unable to retrieve contact right now.", retryable: false };
  }
}

export async function getMyDonorProfile() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { data: null };
  try {
    const mine = await prisma.bloodDonor.findUnique({
      where: { userId: guard.user.id },
    });
    if (!mine) return { data: null };
    return {
      data: {
        name: mine.name,
        bloodGroup: mine.bloodGroup,
        phone: mine.phone,
        department: mine.department || "",
        batch: mine.batch || "",
        lastDonateDate: mine.lastDonateDate ? mine.lastDonateDate.toISOString().slice(0, 10) : "",
        isAvailable: mine.isAvailable,
      },
    };
  } catch {
    return { data: null };
  }
}

/**
 * Unconditional privacy opt-out helper: lets any student (including expired/unpaid pass holders
 * or during read-only mode) immediately mark their existing donor profile unavailable so their
 * contact number is hidden from the public directory.
 */
export async function pauseMyDonorAvailability() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) {
    return { error: guard.status === 503 ? guard.error : "Unauthorized" };
  }

  const rl = await checkPersistentRateLimit(`blood-donor:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many updates. Please try again later." };

  try {
    const existing = await prisma.bloodDonor.findUnique({
      where: { userId: guard.user.id },
      select: { id: true },
    });
    if (!existing) {
      return { error: "No donor profile found to update." };
    }
    await prisma.bloodDonor.update({
      where: { userId: guard.user.id },
      data: { isAvailable: false },
    });
    updateTag(CACHE_TAGS.bloodDonors);
    revalidatePath("/tools/blood-donors");
    return { success: true };
  } catch (err) {
    console.error("Failed to pause donor availability:", err);
    return { error: "Failed to update donor availability" };
  }
}

export async function upsertBloodDonor(raw: unknown) {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) {
    return {
      error:
        guard.status === 503
          ? guard.error
          : "Please sign in with an SEU Student account to manage your donor profile.",
    };
  }

  // Expired/unpaid students who ALREADY have a donor profile may always opt out by toggling isAvailable: false
  const wantsOptOutOnly =
    Boolean(raw) &&
    typeof raw === "object" &&
    (raw as { isAvailable?: unknown }).isAvailable === false;

  if (!guard.user.hasActiveMembership) {
    if (wantsOptOutOnly) {
      const existing = await prisma.bloodDonor.findUnique({
        where: { userId: guard.user.id },
        select: { id: true },
      });
      if (existing) {
        const rl = await checkPersistentRateLimit(`blood-donor:${guard.user.id}`, {
          maxRequests: 10,
          windowSeconds: 3600,
        });
        if (!rl.success) return { error: "Too many updates. Please try again later." };

        try {
          await prisma.bloodDonor.update({
            where: { userId: guard.user.id },
            data: { isAvailable: false },
          });
          updateTag(CACHE_TAGS.bloodDonors);
          revalidatePath("/tools/blood-donors");
          return { success: true };
        } catch (err) {
          console.error("Failed to pause donor availability:", err);
          return { error: "Failed to update donor availability" };
        }
      }
    }

    return {
      error:
        "An active SEU Student Pass is required to register or edit your blood donor profile. Activate your pass at /activate.",
    };
  }

  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("bloodDonors", guard.user.role))
  ) {
    return { error: "Blood Donor registrations are temporarily paused by the administrator." };
  }

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/tools/blood-donors",
      guard.user.role,
      "SEU Blood Donors"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`blood-donor:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many updates. Please try again later." };

  const parsed = donorSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid donor details" };
  }

  const dateRes = parseStrictDonationDate(parsed.data.lastDonateDate);
  if (!dateRes.ok) {
    return { error: dateRes.error };
  }

  try {
    await prisma.bloodDonor.upsert({
      where: { userId: guard.user.id },
      update: {
        name: parsed.data.name,
        bloodGroup: parsed.data.bloodGroup,
        phone: parsed.data.phone,
        department: parsed.data.department || null,
        batch: parsed.data.batch || null,
        lastDonateDate: dateRes.date,
        isAvailable: parsed.data.isAvailable,
      },
      create: {
        userId: guard.user.id,
        name: parsed.data.name,
        bloodGroup: parsed.data.bloodGroup,
        phone: parsed.data.phone,
        department: parsed.data.department || null,
        batch: parsed.data.batch || null,
        lastDonateDate: dateRes.date,
        isAvailable: parsed.data.isAvailable,
      },
    });

    updateTag(CACHE_TAGS.bloodDonors);
    revalidatePath("/tools/blood-donors");
    return { success: true };
  } catch (err) {
    console.error("Failed to save donor:", err);
    return { error: "Failed to save donor profile" };
  }
}

export async function removeMyDonorProfile() {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { error: guard.status === 503 ? guard.error : "Unauthorized" };

  const rl = await checkPersistentRateLimit(`blood-donor-del:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many requests. Please try again later." };

  try {
    await prisma.bloodDonor.deleteMany({ where: { userId: guard.user.id } });
    updateTag(CACHE_TAGS.bloodDonors);
    revalidatePath("/tools/blood-donors");
    return { success: true };
  } catch {
    return { error: "Failed to remove donor profile" };
  }
}
