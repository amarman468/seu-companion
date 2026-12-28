"use server";

import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { revalidatePath } from "next/cache";
import { formatDhakaDate } from "@/lib/timezone";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { deleteStoredFile } from "@/lib/storage";
import { recordAdminAudit } from "@/lib/admin-audit";
import { stripCourseSectionSuffix } from "@/lib/course-faculty-utils";
import {
  assertPageWritable,
  getLiveUiConfig,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { z } from "zod";

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      return await getLiveUiConfig();
    }
  } catch {
    // Fallback cleanly outside request/cache context
  }
  return DEFAULT_UI_CONFIG;
}

const cuidSchema = z.string().cuid();

export interface QuestionPaperFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface QuestionPaperItem {
  id: string;
  courseCode: string;
  courseTitle: string | null;
  departmentCode: string | null;
  facultyName: string | null;
  facultyInitials: string | null;
  examType: string;
  semester: string;
  title: string;
  notes: string | null;
  externalUrl: string | null;
  downloads: number;
  uploaderName: string;
  canDelete: boolean;
  createdAt: string;
  files: QuestionPaperFileMeta[];
}

export interface GetQuestionPapersParams {
  query?: string;
  departmentCode?: string;
  examType?: string;
  semester?: string;
  cursor?: string;
  limit?: number;
}

export async function getQuestionPapers(params?: GetQuestionPapersParams): Promise<{
  data: QuestionPaperItem[];
  nextCursor: string | null;
  totalCount: number;
  error?: string;
}> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    return { data: [], nextCursor: null, totalCount: 0, error: guard.error };
  }

  try {
    const rawLimit = params?.limit ?? 40;
    const take = Math.max(1, Math.min(200, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 40));

    const where: Prisma.QuestionPaperWhereInput = { isApproved: true };

    const dept = params?.departmentCode?.trim();
    if (dept && dept.toUpperCase() !== "ALL") {
      where.departmentCode = dept.slice(0, 20);
    }

    const examType = params?.examType?.trim();
    if (examType && examType.toLowerCase() !== "all") {
      where.examType = examType.slice(0, 40);
    }

    const semester = params?.semester?.trim();
    if (semester && semester.toUpperCase() !== "ALL") {
      where.semester = semester.slice(0, 40);
    }

    const rawQuery = params?.query?.trim().slice(0, 100);
    if (rawQuery) {
      const compactQ = stripCourseSectionSuffix(rawQuery).replace(/[^A-Za-z0-9]/g, "");
      const orConditions: Prisma.QuestionPaperWhereInput[] = [
        { courseCode: { contains: rawQuery, mode: "insensitive" } },
        { courseTitle: { contains: rawQuery, mode: "insensitive" } },
        { title: { contains: rawQuery, mode: "insensitive" } },
        { facultyName: { contains: rawQuery, mode: "insensitive" } },
        { facultyInitials: { contains: rawQuery, mode: "insensitive" } },
        { semester: { contains: rawQuery, mode: "insensitive" } },
      ];
      if (compactQ && compactQ.toLowerCase() !== rawQuery.toLowerCase()) {
        orConditions.push({ courseCode: { contains: compactQ, mode: "insensitive" } });
      }
      where.OR = orConditions;
    }

    const parsedCursor = params?.cursor ? cuidSchema.safeParse(params.cursor) : null;
    const validCursor = parsedCursor?.success ? parsedCursor.data : undefined;

    const [papers, totalCount] = await Promise.all([
      prisma.questionPaper.findMany({
        where,
        include: {
          uploader: { select: { name: true } },
          files: {
            select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
            orderBy: { sortOrder: "asc" },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: take + 1,
        ...(validCursor ? { cursor: { id: validCursor }, skip: 1 } : {}),
      }),
      typeof prisma.questionPaper.count === "function"
        ? prisma.questionPaper.count({ where })
        : Promise.resolve(-1),
    ]);

    const hasMore = papers.length > take;
    const pageRows = hasMore ? papers.slice(0, take) : papers;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const isAdmin = guard.user.role === "ADMIN";
    return {
      data: pageRows.map((p) => ({
        id: p.id,
        courseCode: p.courseCode,
        courseTitle: p.courseTitle,
        departmentCode: p.departmentCode,
        facultyName: p.facultyName,
        facultyInitials: p.facultyInitials,
        examType: p.examType,
        semester: p.semester,
        title: p.title,
        notes: p.notes,
        externalUrl: p.externalUrl,
        downloads: p.downloads,
        uploaderName: p.uploader.name || "SEU Student",
        canDelete: isAdmin || p.uploaderId === guard.user.id,
        createdAt: formatDhakaDate(p.createdAt),
        files: p.files,
      })),
      nextCursor,
      totalCount: totalCount >= 0 ? totalCount : pageRows.length,
    };
  } catch (err) {
    console.error("getQuestionPapers error:", err);
    return { data: [], nextCursor: null, totalCount: 0, error: "Failed to load Question Bank." };
  }
}

export async function deleteQuestionPaper(id: string): Promise<{ ok: boolean; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!cuidSchema.safeParse(id).success) return { ok: false, error: "Invalid question ID" };

  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("questionBank", guard.user.role))
  ) {
    return { ok: false, error: "Question Bank is temporarily disabled by Campus Admin." };
  }

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/dashboard/question-bank",
      guard.user.role,
      "Question Bank"
    );
    if (readOnlyErr) {
      return { ok: false, error: readOnlyErr };
    }
  } else if (guard.user.role !== "ADMIN") {
    const uiConfig = await safeGetLiveUiConfig();
    if (uiConfig.pageOverrides["/dashboard/question-bank"]?.isReadOnly) {
      return { ok: false, error: "Question Bank is currently set to read-only by Campus Admin." };
    }
  }

  const rl = await checkPersistentRateLimit(`qbank-delete:${guard.user.id}`, {
    maxRequests: 30,
    windowSeconds: 3600,
  });
  if (!rl.success) {
    return { ok: false, error: "Too many delete requests. Please try again shortly." };
  }

  try {
    const where =
      guard.user.role === "ADMIN" ? { id } : { id, uploaderId: guard.user.id };
    const existing = await prisma.questionPaper.findFirst({
      where,
      select: {
        id: true,
        uploaderId: true,
        courseCode: true,
        files: { select: { storageKey: true } },
      },
    });
    if (!existing) return { ok: false, error: "Question paper not found or unauthorized" };

    const deleted = await prisma.questionPaper.deleteMany({ where: { id: existing.id } });
    if (deleted.count === 0) return { ok: false, error: "Question paper not found or unauthorized" };

    if (
      guard.user.role === "ADMIN" &&
      existing.uploaderId &&
      existing.uploaderId !== guard.user.id
    ) {
      await recordAdminAudit({
        adminId: guard.user.id,
        action: "QBANK_ADMIN_DELETE_PAPER",
        targetType: "QuestionPaper",
        targetId: existing.id,
        summary: `Deleted Question Bank paper${existing.courseCode ? ` (${existing.courseCode})` : ""}`,
        metadata: { uploaderId: existing.uploaderId, courseCode: existing.courseCode ?? null },
      });
    }

    const storageKeys = existing.files
      .map((f) => f.storageKey)
      .filter((key): key is string => Boolean(key));
    if (storageKeys.length > 0) {
      await Promise.allSettled(storageKeys.map((key) => deleteStoredFile(key)));
    }

    revalidatePath("/dashboard/question-bank");
    return { ok: true };
  } catch {
    return { ok: false, error: "Failed to delete question paper." };
  }
}

export async function trackExternalQuestionClick(id: string): Promise<void> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok || !cuidSchema.safeParse(id).success) return;
  const rl = await checkPersistentRateLimit(`qbank-click:${guard.user.id}:${id}`, {
    maxRequests: 1,
    windowSeconds: 3600,
  });
  if (!rl.success) return;
  await prisma.questionPaper
    .updateMany({
      where: { id, isApproved: true, externalUrl: { not: null } },
      data: { downloads: { increment: 1 } },
    })
    .catch(() => {});
}
