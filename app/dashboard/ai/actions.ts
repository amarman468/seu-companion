"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable, isFeatureEnabledForRole } from "@/lib/site-config";
import { formatDhakaDate } from "@/lib/timezone";
import { normalizeDisplayCourseCode } from "@/lib/course-faculty-utils";
import { z } from "zod";

const MAX_QUIZ_ATTEMPTS_PER_USER = 100;

const saveAttemptSchema = z.object({
  courseCode: z.string().trim().max(40).optional(),
  topic: z.string().trim().min(1).max(200),
  score: z.number().int().min(0).max(10),
  totalQuestions: z.number().int().min(1).max(10),
});

export interface QuizHistoryItem {
  id: string;
  courseCode: string | null;
  topic: string;
  score: number;
  totalQuestions: number;
  date: string;
}

export async function getQuizHistory(): Promise<{ data: QuizHistoryItem[]; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { data: [], error: guard.error };

  try {
    const rows = await prisma.smartQuizAttempt.findMany({
      where: { userId: guard.user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return {
      data: rows.map((r) => ({
        id: r.id,
        courseCode: r.courseCode,
        topic: r.topic,
        score: r.score,
        totalQuestions: r.totalQuestions,
        date: formatDhakaDate(r.createdAt),
      })),
    };
  } catch {
    return { data: [], error: "Could not load your saved quiz history right now." };
  }
}

export async function saveQuizAttempt(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("aiChat", guard.user.role))
  ) {
    return { error: "AI Study Studio is temporarily disabled by Campus Admin." };
  }

  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable(
      "/dashboard/ai",
      guard.user.role,
      "AI Study Studio"
    );
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`quiz-save:${guard.user.id}`, {
    maxRequests: 30,
    windowSeconds: 3600,
  });
  if (!rl.success) {
    return { error: "Too many saved quiz attempts. Please wait a bit." };
  }

  const parsed = saveAttemptSchema.safeParse(raw);
  if (!parsed.success) return { error: "Invalid quiz attempt payload" };

  try {
    const created = await prisma.smartQuizAttempt.create({
      data: {
        userId: guard.user.id,
        courseCode: parsed.data.courseCode
          ? normalizeDisplayCourseCode(parsed.data.courseCode).slice(0, 40) || null
          : null,
        topic: parsed.data.topic,
        score: Math.min(parsed.data.score, parsed.data.totalQuestions),
        totalQuestions: parsed.data.totalQuestions,
      },
    });

    // Keep per-user quiz history bounded to latest 100 rows
    const oldRows = await prisma.smartQuizAttempt.findMany({
      where: { userId: guard.user.id },
      orderBy: { createdAt: "desc" },
      skip: MAX_QUIZ_ATTEMPTS_PER_USER,
      select: { id: true },
      take: 50,
    });
    if (oldRows.length > 0) {
      await prisma.smartQuizAttempt.deleteMany({
        where: { id: { in: oldRows.map((r) => r.id) } },
      });
    }

    return {
      success: true,
      data: {
        id: created.id,
        courseCode: created.courseCode,
        topic: created.topic,
        score: created.score,
        totalQuestions: created.totalQuestions,
        date: formatDhakaDate(created.createdAt),
      },
    };
  } catch {
    return { error: "Failed to save quiz score" };
  }
}
