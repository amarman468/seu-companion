"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireStudentOrAdminAllowUnpaid } from "@/lib/auth-guards";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import {
  computeNextExpiryDate,
  hasActiveMembership,
  normalizeAccessCode,
  normalizeTrxId,
  type PlanCode,
} from "@/lib/membership";
import {
  getLiveMembershipPlansAndChannels,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import { formatDhakaDate } from "@/lib/timezone";

export interface PaymentHistoryItem {
  id: string;
  method: string;
  senderPhone: string | null;
  trxId: string;
  amountBdt: number;
  planCode: string;
  status: string;
  adminNote: string | null;
  createdAt: string;
}

export interface MyMembershipSnapshot {
  name: string | null;
  email: string;
  role: string;
  membershipStatus: string;
  membershipExpiresAt: string | null;
  membershipExpiresLabel: string | null;
  hasActiveMembership: boolean;
  payments: PaymentHistoryItem[];
}

const submitPaymentSchema = z.object({
  planCode: z.enum(["SEMESTER", "LIFETIME"]),
  method: z.enum(["BKASH_MANUAL", "NAGAD_MANUAL"]),
  senderPhone: z
    .string()
    .trim()
    .min(4, "Enter your bKash/Nagad phone number (or last 4 digits)")
    .max(20, "Phone number is too long")
    .regex(/^[+\d\s-]+$/, "Enter digits only for phone number"),
  trxId: z
    .string()
    .trim()
    .min(6, "Transaction ID (TrxID) must be at least 6 characters")
    .max(32, "Transaction ID is too long")
    .regex(/^[a-zA-Z0-9_-]+$/, "Transaction ID must contain only letters and numbers"),
});

const redeemCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, "Access code is too short")
    .max(32, "Access code is too long")
    .regex(/^[a-zA-Z0-9_-]+$/, "Invalid access code format"),
});

export async function getMyMembershipStatus(): Promise<
  { ok: true; data: MyMembershipSnapshot } | { ok: false; error: string }
> {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { ok: false, error: guard.error };

  try {
    const payments = await prisma.membershipPayment.findMany({
      where: { userId: guard.user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        method: true,
        senderPhone: true,
        trxId: true,
        amountBdt: true,
        planCode: true,
        status: true,
        adminNote: true,
        createdAt: true,
      },
    });

    return {
      ok: true,
      data: {
        name: guard.user.name,
        email: guard.user.email,
        role: guard.user.role,
        membershipStatus: guard.user.membershipStatus,
        membershipExpiresAt: guard.user.membershipExpiresAt
          ? guard.user.membershipExpiresAt.toISOString()
          : null,
        membershipExpiresLabel: guard.user.membershipExpiresAt
          ? formatDhakaDate(guard.user.membershipExpiresAt)
          : null,
        hasActiveMembership: guard.user.hasActiveMembership,
        payments: payments.map((p) => ({
          ...p,
          createdAt: formatDhakaDate(p.createdAt),
        })),
      },
    };
  } catch (err) {
    console.error("Failed to fetch membership status:", err);
    return { ok: false, error: "Could not load membership status." };
  }
}

export async function submitMembershipPayment(rawInput: {
  planCode: PlanCode;
  method: "BKASH_MANUAL" | "NAGAD_MANUAL";
  senderPhone: string;
  trxId: string;
}) {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { success: false, error: guard.error };

  const paymentsEnabled =
    typeof isFeatureEnabledForRole === "function"
      ? await isFeatureEnabledForRole("paymentSubmissions", guard.user.role)
      : true;
  if (!paymentsEnabled) {
    return {
      success: false,
      error: "Payment submissions are temporarily paused by the administrator. Please check back soon or redeem an Access Code.",
    };
  }

  const rl = await checkPersistentRateLimit(`membership-pay:${guard.user.id}`, {
    maxRequests: 5,
    windowSeconds: 900,
  });
  if (!rl.success) {
    return {
      success: false,
      error: `Too many payment submissions. Try again in ${Math.ceil(rl.resetInSeconds / 60)} min.`,
    };
  }

  const parsed = submitPaymentSchema.safeParse({
    ...rawInput,
    trxId: normalizeTrxId(rawInput.trxId || ""),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid payment details" };
  }

  const { plans, channels } = await getLiveMembershipPlansAndChannels();
  if (parsed.data.method === "BKASH_MANUAL" && !channels.bkashNumber) {
    return {
      success: false,
      error: "bKash payments are temporarily unavailable. Please use Nagad or redeem an Access Code.",
    };
  }
  if (parsed.data.method === "NAGAD_MANUAL" && !channels.nagadNumber) {
    return {
      success: false,
      error: "Nagad payments are not enabled yet. Please pay via bKash or redeem an Access Code.",
    };
  }

  if (guard.user.membershipStatus === "ACTIVE" && guard.user.membershipExpiresAt === null) {
    return {
      success: false,
      error: "You already hold a Lifetime SEU Student Pass — no additional payment is needed.",
    };
  }

  const plan = plans[parsed.data.planCode];
  const normalizedTrx = normalizeTrxId(parsed.data.trxId);
  const cleanPhone = parsed.data.senderPhone.replace(/\s+/g, "");

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      // Lock the user row so concurrent submissions cannot create duplicate PENDING payments
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${guard.user.id} FOR UPDATE`;

      const freshUser = await tx.user.findUnique({
        where: { id: guard.user.id },
        select: { membershipStatus: true, membershipExpiresAt: true },
      });
      if (freshUser?.membershipStatus === "ACTIVE" && freshUser.membershipExpiresAt === null) {
        return {
          success: false as const,
          error: "You already hold a Lifetime SEU Student Pass — no additional payment is needed.",
        };
      }

      const existingPending = await tx.membershipPayment.findFirst({
        where: { userId: guard.user.id, status: "PENDING" },
        select: { id: true, trxId: true },
      });
      if (existingPending) {
        return {
          success: false as const,
          error: `You already have a pending verification (TrxID: ${existingPending.trxId}). Please wait for Admin approval or contact support if you need it updated.`,
        };
      }

      await tx.membershipPayment.create({
        data: {
          userId: guard.user.id,
          method: parsed.data.method,
          senderPhone: cleanPhone,
          trxId: normalizedTrx,
          amountBdt: plan.priceBdt,
          planCode: plan.code,
          durationDays: plan.durationDays,
          status: "PENDING",
        },
      });

      // Keep active users ACTIVE while their early renewal is being verified, using the locked freshUser state
      const freshHasActive = hasActiveMembership(
        guard.user.role,
        freshUser?.membershipStatus,
        freshUser?.membershipExpiresAt
      );
      if (!freshHasActive) {
        await tx.user.update({
          where: { id: guard.user.id },
          data: { membershipStatus: "PENDING" },
        });
      }

      return { success: true as const };
    });

    if (!txResult.success) {
      return txResult;
    }

    revalidatePath("/activate");
    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return {
        success: false,
        error: "This Transaction ID (TrxID) has already been submitted. Please check your TrxID.",
      };
    }
    console.error("Failed to submit membership payment:", err);
    return { success: false, error: "Failed to submit payment verification. Please try again." };
  }
}

export async function redeemAccessCode(rawCode: string) {
  const guard = await requireStudentOrAdminAllowUnpaid();
  if (!guard.ok) return { success: false, error: guard.error };

  const reqHeaders = await headers();
  const resolvedIp = resolveClientIp(reqHeaders);

  const [userRl, ipRl] = await Promise.all([
    checkPersistentRateLimit(`code-redeem:${guard.user.id}`, {
      maxRequests: 10,
      windowSeconds: 900,
    }),
    resolvedIp !== null
      ? checkPersistentRateLimit(`code-redeem-ip:${resolvedIp}`, {
          maxRequests: 20,
          windowSeconds: 900,
        })
      : Promise.resolve({ success: true }),
  ]);
  if (!userRl.success || !ipRl.success) {
    return { success: false, error: "Too many code attempts. Please wait 15 minutes and try again." };
  }

  const normalized = normalizeAccessCode(rawCode || "");
  const parsed = redeemCodeSchema.safeParse({ code: normalized });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid access code" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "AccessCode" WHERE "code" = ${parsed.data.code} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new Error("CODE_INVALID");
      }

      // Lock user row to serialize concurrent membership/code updates
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${guard.user.id} FOR UPDATE`;

      const accessCode = await tx.accessCode.findUnique({
        where: { id: locked[0].id },
      });
      if (!accessCode || !accessCode.isActive) {
        throw new Error("CODE_INVALID");
      }
      if (accessCode.expiresAt && accessCode.expiresAt.getTime() <= Date.now()) {
        throw new Error("CODE_EXPIRED");
      }
      if (accessCode.usedCount >= accessCode.maxUses) {
        throw new Error("CODE_EXHAUSTED");
      }

      const currentUser = await tx.user.findUnique({
        where: { id: guard.user.id },
        select: { membershipStatus: true, membershipExpiresAt: true },
      });

      // Never downgrade an existing active Lifetime pass to a finite expiry date
      const isAlreadyLifetime =
        currentUser?.membershipStatus === "ACTIVE" && currentUser.membershipExpiresAt === null;
      if (isAlreadyLifetime) {
        throw new Error("ALREADY_LIFETIME");
      }

      const nextExpiry = computeNextExpiryDate(
        currentUser?.membershipExpiresAt,
        accessCode.durationDays
      );

      // Unique trxId per (code, user) prevents redeeming the same multi-use code twice
      await tx.membershipPayment.create({
        data: {
          userId: guard.user.id,
          method: "ACCESS_CODE",
          trxId: `CODE:${accessCode.code}:${guard.user.id}`,
          amountBdt: 0,
          planCode: accessCode.planCode,
          durationDays: accessCode.durationDays,
          status: "APPROVED",
          reviewedAt: new Date(),
          adminNote: `Redeemed access code ${accessCode.code}`,
        },
      });

      await tx.accessCode.update({
        where: { id: accessCode.id },
        data: { usedCount: { increment: 1 } },
      });

      await tx.user.update({
        where: { id: guard.user.id },
        data: {
          membershipStatus: "ACTIVE",
          membershipExpiresAt: nextExpiry,
        },
      });

      return {
        planCode: accessCode.planCode,
        expiresLabel: nextExpiry ? formatDhakaDate(nextExpiry) : "Lifetime",
      };
    });

    revalidatePath("/activate");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/admin");
    return { success: true, ...result };
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === "CODE_INVALID") {
        return { success: false, error: "Invalid or inactive access code." };
      }
      if (err.message === "CODE_EXPIRED") {
        return { success: false, error: "This access code has expired." };
      }
      if (err.message === "CODE_EXHAUSTED") {
        return { success: false, error: "This access code has reached its redemption limit." };
      }
      if (err.message === "ALREADY_LIFETIME") {
        return { success: false, error: "You already hold a Lifetime SEU Student Pass." };
      }
    }
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return { success: false, error: "You have already redeemed this access code." };
    }
    console.error("Access code redemption failed:", err);
    return { success: false, error: "Could not redeem access code. Please try again." };
  }
}
