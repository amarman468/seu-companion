"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { revalidatePath } from "next/cache";
import { formatDhakaDate } from "@/lib/timezone";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { deleteStoredFile } from "@/lib/storage";
import { getLiveUiConfig } from "@/lib/site-config";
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

export async function getQuestionPapers(): Promise<{
  data: QuestionPaperItem[];
  error?: string;
}> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { data: [], error: guard.error };

  try {
    const papers = await prisma.questionPaper.findMany({
      where: { isApproved: true },
      include: {
        uploader: { select: { name: true } },
        files: {
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          orderBy: { sortOrder: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const isAdmin = guard.user.role === "ADMIN";
    return {
      data: papers.map((p) => ({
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
    };
  } catch (err) {
    console.error("getQuestionPapers error:", err);
    return { data: [], error: "Failed to load Question Bank." };
  }
}

export async function deleteQuestionPaper(id: string): Promise<{ ok: boolean; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!cuidSchema.safeParse(id).success) return { ok: false, error: "Invalid question ID" };

  if (guard.user.role !== "ADMIN") {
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
        files: { select: { storageKey: true } },
      },
    });
    if (!existing) return { ok: false, error: "Question paper not found or unauthorized" };

    const deleted = await prisma.questionPaper.deleteMany({ where: { id: existing.id } });
    if (deleted.count === 0) return { ok: false, error: "Question paper not found or unauthorized" };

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
    .update({ where: { id }, data: { downloads: { increment: 1 } } })
    .catch(() => {});
}
