"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  ingestCourseFacultyFromSchedules,
  normalizeDisplayCourseCode,
  type ScheduleFacultySyncResult,
} from "@/lib/course-faculty";
import { isValidIsoDate, type ExamItem, type ExamType } from "@/lib/exam-utils";

const MAX_EXAMS_PER_USER = 100;
const cuidSchema = z.string().cuid();

const EXAM_TYPES = ["Midterm", "Final", "Lab Exam", "Quiz"] as const;

const examEntrySchema = z
  .object({
    courseCode: z.string().trim().min(1, "Course code is required").max(40),
    courseTitle: z.string().trim().max(140).optional().default(""),
    examType: z.enum(EXAM_TYPES).optional().default("Final"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
      .refine((v) => isValidIsoDate(v), "Enter a valid calendar date"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid start time"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid end time"),
    room: z.string().trim().max(60).optional().default("TBA"),
    seatNumber: z.string().trim().max(40).optional().default(""),
    faculty: z.string().trim().max(100).optional().default("TBA"),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "End time must be after start time",
  });

const batchImportSchema = z.array(examEntrySchema).min(1).max(100);

async function syncExamFacultyBestEffort(
  userId: string,
  entries: Array<{ courseCode: string; faculty?: string | null }>
): Promise<ScheduleFacultySyncResult> {
  try {
    const synced = await ingestCourseFacultyFromSchedules(userId, entries);
    if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0) {
      updateTag(CACHE_TAGS.faculty);
      revalidatePath("/dashboard/faculty");
    }
    if (synced.createdFaculty > 0 || synced.enrichedFaculty > 0 || synced.mappingsAdded > 0) {
      updateTag(CACHE_TAGS.courseFaculty);
      revalidatePath("/tools/curriculum");
      revalidatePath("/tools/course-catalog");
    }
    return synced;
  } catch (err) {
    console.warn("Non-fatal exam faculty sync error:", err);
    return { createdFaculty: 0, enrichedFaculty: 0, mappingsAdded: 0 };
  }
}

function mapRow(r: {
  id: string;
  courseCode: string;
  courseTitle: string;
  examType: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  seatNumber: string | null;
  faculty: string;
  notes: string | null;
}): ExamItem {
  const validType: ExamType = (EXAM_TYPES as readonly string[]).includes(r.examType)
    ? (r.examType as ExamType)
    : "Final";
  return {
    id: r.id,
    courseCode: r.courseCode,
    courseTitle: r.courseTitle,
    examType: validType,
    date: r.date,
    startTime: r.startTime,
    endTime: r.endTime,
    room: r.room || "TBA",
    seatNumber: r.seatNumber || "",
    faculty: r.faculty || "TBA",
    notes: r.notes || "",
  };
}

export async function getExamSchedules(): Promise<{ data: ExamItem[]; error?: string }> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { data: [], error: guard.error };

  try {
    const rows = await prisma.examSchedule.findMany({
      where: { userId: guard.user.id },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: MAX_EXAMS_PER_USER,
    });
    return { data: rows.map(mapRow) };
  } catch (err) {
    console.error("Failed to fetch exam schedules:", err);
    return { data: [], error: "Failed to load exam schedules" };
  }
}

export async function createExamSchedule(raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/exams", guard.user.role, "Exam Routine Studio");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`exam-write:${guard.user.id}`, {
    maxRequests: 60,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many exam changes. Please wait a moment." };

  const parsed = examEntrySchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid exam details" };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${guard.user.id} FOR UPDATE`;
      const count = await tx.examSchedule.count({ where: { userId: guard.user.id } });
      if (count >= MAX_EXAMS_PER_USER) {
        throw new Error("LIMIT_REACHED");
      }
      const code = normalizeDisplayCourseCode(parsed.data.courseCode).toUpperCase();
      return tx.examSchedule.create({
        data: {
          userId: guard.user.id,
          courseCode: code,
          courseTitle: parsed.data.courseTitle || code,
          examType: parsed.data.examType,
          date: parsed.data.date,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          room: parsed.data.room || "TBA",
          seatNumber: parsed.data.seatNumber || null,
          faculty: parsed.data.faculty || "TBA",
          notes: parsed.data.notes || null,
        },
      });
    });

    await syncExamFacultyBestEffort(guard.user.id, [
      { courseCode: created.courseCode, faculty: created.faculty },
    ]);

    revalidatePath("/dashboard/exams");
    revalidatePath("/dashboard");
    return { success: true, data: mapRow(created) };
  } catch (err) {
    if (err instanceof Error && err.message === "LIMIT_REACHED") {
      return { error: `Maximum of ${MAX_EXAMS_PER_USER} exams reached. Remove older exams first.` };
    }
    console.error("Create exam error:", err);
    return { error: "Failed to save exam slot" };
  }
}

export async function updateExamSchedule(id: string, raw: unknown) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/exams", guard.user.role, "Exam Routine Studio");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  if (!cuidSchema.safeParse(id).success) return { error: "Invalid exam ID" };

  const rl = await checkPersistentRateLimit(`exam-write:${guard.user.id}`, {
    maxRequests: 60,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many exam changes. Please wait a moment." };

  const parsed = examEntrySchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid exam details" };
  }

  try {
    const code = normalizeDisplayCourseCode(parsed.data.courseCode).toUpperCase();
    const res = await prisma.examSchedule.updateMany({
      where: { id, userId: guard.user.id },
      data: {
        courseCode: code,
        courseTitle: parsed.data.courseTitle || code,
        examType: parsed.data.examType,
        date: parsed.data.date,
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        room: parsed.data.room || "TBA",
        seatNumber: parsed.data.seatNumber || null,
        faculty: parsed.data.faculty || "TBA",
        notes: parsed.data.notes || null,
      },
    });
    if (res.count === 0) return { error: "Exam not found" };

    const updated = await prisma.examSchedule.findFirst({
      where: { id, userId: guard.user.id },
    });
    if (!updated) return { error: "Exam not found" };

    await syncExamFacultyBestEffort(guard.user.id, [
      { courseCode: updated.courseCode, faculty: updated.faculty },
    ]);

    revalidatePath("/dashboard/exams");
    revalidatePath("/dashboard");
    return { success: true, data: mapRow(updated) };
  } catch (err) {
    console.error("Update exam error:", err);
    return { error: "Failed to update exam" };
  }
}

export async function deleteExamSchedule(id: string) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/exams", guard.user.role, "Exam Routine Studio");
    if (readOnlyErr) return { error: readOnlyErr };
  }
  if (!cuidSchema.safeParse(id).success) return { error: "Invalid exam ID" };

  const rl = await checkPersistentRateLimit(`exam-write:${guard.user.id}`, {
    maxRequests: 60,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many exam changes. Please wait a moment." };

  try {
    await prisma.examSchedule.deleteMany({
      where: { id, userId: guard.user.id },
    });
    revalidatePath("/dashboard/exams");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to delete exam" };
  }
}

export async function importExamSchedules(rawRows: unknown): Promise<{
  success?: boolean;
  added?: number;
  skipped?: number;
  skippedDuplicates?: number;
  skippedLimit?: number;
  facultySynced?: ScheduleFacultySyncResult;
  data?: ExamItem[];
  error?: string;
}> {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/exams", guard.user.role, "Exam Routine Studio");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`exam-import:${guard.user.id}`, {
    maxRequests: 25,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many import attempts. Please try again later." };

  const parsed = batchImportSchema.safeParse(rawRows);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid exam import list" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${guard.user.id} FOR UPDATE`;
      const existing = await tx.examSchedule.findMany({
        where: { userId: guard.user.id },
        select: { courseCode: true, date: true, startTime: true },
      });

      const existingKeys = new Set(
        existing.map((e) => `${e.courseCode.toUpperCase()}|${e.date}|${e.startTime}`)
      );

      const toInsert: Array<{
        userId: string;
        courseCode: string;
        courseTitle: string;
        examType: string;
        date: string;
        startTime: string;
        endTime: string;
        room: string;
        seatNumber: string | null;
        faculty: string;
        notes: string | null;
      }> = [];

      const availableSlots = Math.max(0, MAX_EXAMS_PER_USER - existing.length);
      let skippedDuplicates = 0;
      let skippedLimit = 0;

      for (const row of parsed.data) {
        const code = normalizeDisplayCourseCode(row.courseCode).toUpperCase();
        const key = `${code}|${row.date}|${row.startTime}`;
        if (existingKeys.has(key)) {
          skippedDuplicates++;
          continue;
        }
        if (toInsert.length >= availableSlots) {
          skippedLimit++;
          continue;
        }
        existingKeys.add(key);
        toInsert.push({
          userId: guard.user.id,
          courseCode: code,
          courseTitle: row.courseTitle || code,
          examType: row.examType,
          date: row.date,
          startTime: row.startTime,
          endTime: row.endTime,
          room: row.room || "TBA",
          seatNumber: row.seatNumber || null,
          faculty: row.faculty || "TBA",
          notes: row.notes || null,
        });
      }

      if (toInsert.length > 0) {
        await tx.examSchedule.createMany({ data: toInsert });
      }

      const all = await tx.examSchedule.findMany({
        where: { userId: guard.user.id },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        take: MAX_EXAMS_PER_USER,
      });

      return {
        added: toInsert.length,
        skipped: skippedDuplicates + skippedLimit,
        skippedDuplicates,
        skippedLimit,
        data: all.map(mapRow),
        insertedEntries: toInsert.map((row) => ({
          courseCode: row.courseCode,
          faculty: row.faculty,
        })),
      };
    });

    const { insertedEntries, ...importSummary } = result;
    const facultySynced =
      insertedEntries.length > 0
        ? await syncExamFacultyBestEffort(guard.user.id, insertedEntries)
        : { createdFaculty: 0, enrichedFaculty: 0, mappingsAdded: 0 };

    revalidatePath("/dashboard/exams");
    revalidatePath("/dashboard");
    return { success: true, ...importSummary, facultySynced };
  } catch (err) {
    console.error("Batch import exam error:", err);
    return { error: "Failed to import exams" };
  }
}

export async function clearAllExamSchedules() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) return { error: guard.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/exams", guard.user.role, "Exam Routine Studio");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const rl = await checkPersistentRateLimit(`exam-write:${guard.user.id}`, {
    maxRequests: 60,
    windowSeconds: 3600,
  });
  if (!rl.success) return { error: "Too many exam changes. Please wait a moment." };

  try {
    await prisma.examSchedule.deleteMany({ where: { userId: guard.user.id } });
    revalidatePath("/dashboard/exams");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to clear exam schedule" };
  }
}
