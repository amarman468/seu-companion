"use server";

import prisma from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable } from "@/lib/site-config";
import { calculateEarnedCredits, calculateExactCGPA, getGradePoint } from "@/lib/constants";
import {
  EMPTY_RESUME,
  normalizeResumeTemplate,
  sanitizeResumeData,
  type ResumeData,
  type ResumeTemplateKey,
} from "@/lib/resume-utils";
import { revalidatePath } from "next/cache";

export interface LoadedCloudResume {
  exists: boolean;
  template: ResumeTemplateKey;
  data: ResumeData;
  updatedAt: string | null;
}

export interface SeuProfileAutofill {
  name: string;
  email: string;
  studentId: string | null;
  batch: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  cgpa: string | null;
  earnedCredits: number;
  cpHandle: string | null;
  cpRank: string | null;
  cpMaxRating: number;
}

export async function getStudentResume(): Promise<{
  data?: LoadedCloudResume;
  error?: string;
}> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  try {
    const record = await prisma.studentResume.findUnique({
      where: { userId: guard.user.id },
    });

    if (!record) {
      return {
        data: {
          exists: false,
          template: "classic",
          data: EMPTY_RESUME,
          updatedAt: null,
        },
      };
    }

    return {
      data: {
        exists: true,
        template: normalizeResumeTemplate(record.template),
        data: sanitizeResumeData(record.data),
        updatedAt: record.updatedAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("getStudentResume error:", err);
    return { error: "Failed to load saved resume." };
  }
}

export async function saveStudentResume(input: {
  template: unknown;
  data: unknown;
}): Promise<{ success?: boolean; updatedAt?: string; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/dashboard/resume",
      guard.user.role,
      "ATS Resume Studio"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

  if (!input || typeof input !== "object") {
    return { error: "Invalid resume payload." };
  }

  const rl = await checkPersistentRateLimit(`resume-save:${guard.user.id}`, {
    maxRequests: 240,
    windowSeconds: 3600,
  });
  if (!rl.success) {
    return {
      error: `Too many save attempts. Try again in ${Math.ceil(rl.resetInSeconds / 60)} min.`,
    };
  }

  const template = normalizeResumeTemplate(input.template);
  const sanitized = sanitizeResumeData(input.data);

  try {
    const saved = await prisma.studentResume.upsert({
      where: { userId: guard.user.id },
      create: {
        userId: guard.user.id,
        template,
        data: sanitized as unknown as Prisma.InputJsonValue,
      },
      update: {
        template,
        data: sanitized as unknown as Prisma.InputJsonValue,
      },
      select: { updatedAt: true },
    });

    revalidatePath("/dashboard/resume");
    return { success: true, updatedAt: saved.updatedAt.toISOString() };
  } catch (err) {
    console.error("saveStudentResume error:", err);
    return { error: "Failed to sync resume to cloud." };
  }
}

export async function resetStudentResume(): Promise<{ success?: boolean; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/dashboard/resume",
      guard.user.role,
      "ATS Resume Studio"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`resume-reset:${guard.user.id}`, {
    maxRequests: 20,
    windowSeconds: 3600,
  });
  if (!rl.success) {
    return { error: "Too many reset requests. Please try again later." };
  }

  try {
    await prisma.studentResume.deleteMany({
      where: { userId: guard.user.id },
    });
    revalidatePath("/dashboard/resume");
    return { success: true };
  } catch (err) {
    console.error("resetStudentResume error:", err);
    return { error: "Failed to reset cloud resume." };
  }
}

export async function getSeuProfileForResume(): Promise<{
  data?: SeuProfileAutofill;
  error?: string;
}> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  try {
    const [user, semesters] = await Promise.all([
      prisma.user.findUnique({
        where: { id: guard.user.id },
        select: {
          name: true,
          email: true,
          studentId: true,
          batch: true,
          department: { select: { name: true, code: true } },
          cpProfile: { select: { handle: true, cfRank: true, maxRating: true } },
        },
      }),
      prisma.semesterRecord.findMany({
        where: { userId: guard.user.id },
        include: { courseGrades: true },
        orderBy: { semesterNumber: "asc" },
        take: 30,
      }),
    ]);

    if (!user) return { error: "Profile not found." };

    let cgpa: string | null = null;
    let earnedCredits = 0;

    if (semesters.length > 0) {
      const normalized = semesters.map((s) => ({
        courses: s.courseGrades.map((c) => ({
          courseName: c.courseName,
          credits: c.credits,
          grade: c.grade,
          gradePoint: getGradePoint(c.grade),
        })),
      }));
      const computed = calculateExactCGPA(normalized);
      earnedCredits = calculateEarnedCredits(normalized);
      if (computed > 0) {
        cgpa = computed.toFixed(2);
      }
    }

    return {
      data: {
        name: user.name || "",
        email: user.email || "",
        studentId: user.studentId || null,
        batch: user.batch || null,
        departmentName: user.department?.name || null,
        departmentCode: user.department?.code || null,
        cgpa,
        earnedCredits,
        cpHandle: user.cpProfile?.handle || null,
        cpRank: user.cpProfile?.cfRank || null,
        cpMaxRating: user.cpProfile?.maxRating ?? 0,
      },
    };
  } catch (err) {
    console.error("getSeuProfileForResume error:", err);
    return { error: "Could not read your SEU profile." };
  }
}
