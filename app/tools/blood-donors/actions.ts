"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const donorSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  bloodGroup: z.enum(BLOOD_GROUPS),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{7,18}$/, "Enter a valid Bangladesh phone number"),
  department: z.string().trim().max(20).optional(),
  batch: z.string().trim().max(20).optional(),
  lastDonateDate: z.string().optional(),
  isAvailable: z.boolean().default(true),
});

export interface PublicBloodDonor {
  id: string;
  name: string;
  bloodGroup: string;
  phone: string;
  department: string | null;
  batch: string | null;
  lastDonateDate: string | null;
  isAvailable: boolean;
  isEligibleByDate: boolean;
}

function isEligibleByLastDonation(lastDate: Date | null): boolean {
  if (!lastDate) return true;
  const daysSince = (Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24);
  return daysSince >= 90; // Standard 90-day donation interval
}

export async function getBloodDonors() {
  try {
    const donors = await prisma.bloodDonor.findMany({
      orderBy: [{ isAvailable: "desc" }, { updatedAt: "desc" }],
      take: 250,
    });

    const formatted: PublicBloodDonor[] = donors.map((d) => ({
      id: d.id,
      name: d.name,
      bloodGroup: d.bloodGroup,
      phone: d.phone,
      department: d.department,
      batch: d.batch,
      lastDonateDate: d.lastDonateDate ? d.lastDonateDate.toISOString().slice(0, 10) : null,
      isAvailable: d.isAvailable,
      isEligibleByDate: isEligibleByLastDonation(d.lastDonateDate),
    }));

    return { data: formatted };
  } catch (err) {
    console.error("Failed to fetch blood donors:", err);
    return { error: "Failed to load blood donors", data: [] as PublicBloodDonor[] };
  }
}

export async function getMyDonorProfile() {
  const guard = await requireStudentOrAdmin();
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

export async function upsertBloodDonor(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: "Please sign in as an SEU student to register as a donor." };

  const rl = await checkPersistentRateLimit(`blood-donor:${guard.user.id}`, {
    maxRequests: 10,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many updates. Please try again later." };

  const parsed = donorSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid donor details" };
  }

  let parsedDate: Date | null = null;
  if (parsed.data.lastDonateDate && parsed.data.lastDonateDate.trim()) {
    const candidate = new Date(`${parsed.data.lastDonateDate.trim()}T00:00:00Z`);
    if (Number.isNaN(candidate.getTime())) {
      return { error: "Invalid last donation date" };
    }
    parsedDate = candidate;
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
        lastDonateDate: parsedDate,
        isAvailable: parsed.data.isAvailable,
      },
      create: {
        userId: guard.user.id,
        name: parsed.data.name,
        bloodGroup: parsed.data.bloodGroup,
        phone: parsed.data.phone,
        department: parsed.data.department || null,
        batch: parsed.data.batch || null,
        lastDonateDate: parsedDate,
        isAvailable: parsed.data.isAvailable,
      },
    });

    revalidatePath("/tools/blood-donors");
    return { success: true };
  } catch (err) {
    console.error("Failed to save donor:", err);
    return { error: "Failed to save donor profile" };
  }
}

export async function removeMyDonorProfile() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: "Unauthorized" };
  try {
    await prisma.bloodDonor.deleteMany({ where: { userId: guard.user.id } });
    revalidatePath("/tools/blood-donors");
    return { success: true };
  } catch {
    return { error: "Failed to remove donor profile" };
  }
}
