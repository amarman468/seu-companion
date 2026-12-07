"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { formatDhakaDate } from "@/lib/timezone";
import { z } from "zod";

const saveAttemptSchema = z.object({
  courseCode: z.string().trim().max(30).optional(),
  topic: z.string().trim().min(1).max(200),
  score: z.number().int().min(0).max(50),
  totalQuestions: z.number().int().min(1).max(50),
});

export interface QuizHistoryItem {
  id: string;
  courseCode: string | null;
  topic: string;
  score: number;
  totalQuestions: number;
  date: string;
}

export async function getQuizHistory(): Promise<{ data: QuizHistoryItem[] }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { data: [] };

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
    return { data: [] };
  }
}

export async function saveQuizAttempt(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };

  const parsed = saveAttemptSchema.safeParse(raw);
  if (!parsed.success) return { error: "Invalid quiz attempt payload" };

  try {
    const created = await prisma.smartQuizAttempt.create({
      data: {
        userId: guard.user.id,
        courseCode: parsed.data.courseCode || null,
        topic: parsed.data.topic,
        score: Math.min(parsed.data.score, parsed.data.totalQuestions),
        totalQuestions: parsed.data.totalQuestions,
      },
    });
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
