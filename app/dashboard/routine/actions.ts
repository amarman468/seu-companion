"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  ingestCourseFacultyFromSchedules,
  normalizeDisplayCourseCode,
  type ScheduleFacultySyncResult,
} from "@/lib/course-faculty";
import { z } from "zod";

const MAX_CLASSES_PER_USER = 100;
const cuidSchema = z.string().cuid();

const classBaseSchema = z.object({
  courseCode: z.string().trim().min(1, "Course code is required").max(20),
  courseName: z.string().trim().min(1, "Course name is required").max(100),
  teacher: z.string().trim().max(100).optional().nullable(),
  room: z.string().trim().max(50).optional().nullable(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid start time format"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid end time format"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Invalid color hex code")
    .optional()
    .default("#3b82f6"),
  alarmEnabled: z.boolean().optional().default(true),
  alarmMinutesBefore: z.number().int().min(0).max(120).optional().default(15),
});

const classSchema = classBaseSchema.refine((d) => d.endTime > d.startTime, {
  message: "End time must be later than start time",
});

const bulkClassItemSchema = classBaseSchema
  .extend({
    facultyInitials: z.string().trim().max(12).optional().nullable(),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "End time must be later than start time",
  });

function formatTeacherLabelForSync(
  teacher?: string | null,
  facultyInitials?: string | null
): string | null {
  const cleanTeacher = (teacher || "").trim();
  const cleanInitials = (facultyInitials || "").trim().toUpperCase();
  if (!cleanTeacher && !cleanInitials) return null;
  if (cleanInitials && cleanTeacher && !/^\[/.test(cleanTeacher)) {
    return `[${cleanInitials}] ${cleanTeacher}`;
  }
  return cleanTeacher || (cleanInitials ? `[${cleanInitials}]` : null);
}

async function syncRoutineFacultyBestEffort(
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
    console.warn("Non-fatal routine faculty sync error:", err);
    return { createdFaculty: 0, enrichedFaculty: 0, mappingsAdded: 0 };
  }
}

const classSelect = {
  id: true,
  courseName: true,
  courseCode: true,
  teacher: true,
  room: true,
  dayOfWeek: true,
  startTime: true,
  endTime: true,
  color: true,
  alarmEnabled: true,
  alarmMinutesBefore: true,
} as const;

export async function getClasses() {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };

  try {
    const classes = await prisma.classSchedule.findMany({
      where: { userId: authRes.user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      select: classSelect,
      take: MAX_CLASSES_PER_USER,
    });
    return { data: classes };
  } catch {
    return { error: "Failed to fetch classes" };
  }
}

export async function addClass(rawData: unknown) {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/routine", authRes.user.role, "Class Routine");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  const parsed = classSchema.safeParse(rawData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const rl = await checkPersistentRateLimit(`class-add:${authRes.user.id}`, {
    maxRequests: 30,
    windowSeconds: 300,
  });
  if (!rl.success) return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };

  try {
    const newClass = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
      const currentCount = await tx.classSchedule.count({
        where: { userId: authRes.user.id },
      });
      if (currentCount >= MAX_CLASSES_PER_USER) {
        throw new Error("LIMIT_EXCEEDED");
      }

      const cleanCourseCode = normalizeDisplayCourseCode(parsed.data.courseCode).slice(0, 20);
      return tx.classSchedule.create({
        data: {
          ...parsed.data,
          courseCode: cleanCourseCode || parsed.data.courseCode,
          userId: authRes.user.id,
        },
        select: classSelect,
      });
    });

    await syncRoutineFacultyBestEffort(authRes.user.id, [
      { courseCode: parsed.data.courseCode, faculty: parsed.data.teacher },
    ]);

    revalidatePath("/dashboard/routine");
    revalidatePath("/dashboard");
    return { success: true, data: newClass };
  } catch (err) {
    if (err instanceof Error && err.message === "LIMIT_EXCEEDED") {
      return { error: `Maximum limit of ${MAX_CLASSES_PER_USER} classes reached.` };
    }
    return { error: "Failed to add class" };
  }
}

export async function updateClass(id: string, rawData: unknown) {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/routine", authRes.user.role, "Class Routine");
    if (readOnlyErr) return { error: readOnlyErr };
  }
  if (!cuidSchema.safeParse(id).success) return { error: "Invalid class ID" };

  const parsed = classSchema.safeParse(rawData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const rl = await checkPersistentRateLimit(`class-update:${authRes.user.id}`, {
    maxRequests: 40,
    windowSeconds: 300,
  });
  if (!rl.success) return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };

  try {
    const cleanCourseCode = normalizeDisplayCourseCode(parsed.data.courseCode).slice(0, 20);
    const updated = await prisma.classSchedule.updateMany({
      where: { id, userId: authRes.user.id },
      data: {
        ...parsed.data,
        courseCode: cleanCourseCode || parsed.data.courseCode,
      },
    });
    if (updated.count === 0) {
      return { error: "Class not found or unauthorized" };
    }

    const refreshed = await prisma.classSchedule.findUnique({
      where: { id },
      select: classSelect,
    });

    await syncRoutineFacultyBestEffort(authRes.user.id, [
      { courseCode: parsed.data.courseCode, faculty: parsed.data.teacher },
    ]);

    revalidatePath("/dashboard/routine");
    revalidatePath("/dashboard");
    return { success: true, data: refreshed };
  } catch {
    return { error: "Failed to update class" };
  }
}

export async function toggleClassAlarm(id: string, alarmEnabled: boolean) {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/routine", authRes.user.role, "Class Routine");
    if (readOnlyErr) return { error: readOnlyErr };
  }
  if (!cuidSchema.safeParse(id).success || typeof alarmEnabled !== "boolean") {
    return { error: "Invalid alarm update" };
  }

  const rl = await checkPersistentRateLimit(`class-alarm:${authRes.user.id}`, {
    maxRequests: 60,
    windowSeconds: 300,
  });
  if (!rl.success) return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };

  try {
    const updated = await prisma.classSchedule.updateMany({
      where: { id, userId: authRes.user.id },
      data: { alarmEnabled },
    });
    if (updated.count === 0) {
      return { error: "Class not found or unauthorized" };
    }

    revalidatePath("/dashboard/routine");
    return { success: true };
  } catch {
    return { error: "Failed to toggle alarm" };
  }
}

export async function deleteClass(id: string) {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/routine", authRes.user.role, "Class Routine");
    if (readOnlyErr) return { error: readOnlyErr };
  }
  if (!cuidSchema.safeParse(id).success) return { error: "Invalid class ID" };

  const rl = await checkPersistentRateLimit(`class-delete:${authRes.user.id}`, {
    maxRequests: 40,
    windowSeconds: 300,
  });
  if (!rl.success) return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };

  try {
    const deleted = await prisma.classSchedule.deleteMany({
      where: { id, userId: authRes.user.id },
    });
    if (deleted.count === 0) {
      return { error: "Class not found or unauthorized" };
    }

    revalidatePath("/dashboard/routine");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to delete class" };
  }
}

const getCachedCoursesByDepartment = unstable_cache(
  async (departmentKey: string) => {
    const departmentId = departmentKey === "ALL" ? undefined : departmentKey;
    return prisma.course.findMany({
      where: departmentId ? { departmentId } : undefined,
      orderBy: { code: "asc" },
      take: 2000,
    });
  },
  ["routine-courses-v2"],
  { tags: [CACHE_TAGS.courses], revalidate: 3600 }
);

const getCachedRoutineFaculty = unstable_cache(
  async () => {
    return prisma.faculty.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
      take: 2000,
    });
  },
  ["routine-faculty-v2"],
  { tags: [CACHE_TAGS.faculty], revalidate: 3600 }
);

export async function getCourses() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const user = await prisma.user.findUnique({
      where: { id: authRes.user.id },
      select: { departmentId: true },
    });
    const courses = await getCachedCoursesByDepartment("ALL");
    // Sort a shallow copy so unstable_cache's shared array is never mutated across requests
    if (user?.departmentId) {
      const ownDeptId = user.departmentId;
      const sorted = [...courses].sort((a, b) => {
        const aOwn = a.departmentId === ownDeptId ? 0 : 1;
        const bOwn = b.departmentId === ownDeptId ? 0 : 1;
        if (aOwn !== bOwn) return aOwn - bOwn;
        return a.code.localeCompare(b.code);
      });
      return { data: sorted };
    }
    return { data: courses };
  } catch {
    return { error: "Failed to fetch courses" };
  }
}

export async function getFacultyList() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const faculty = await getCachedRoutineFaculty();
    return { data: faculty };
  } catch {
    return { error: "Failed to fetch faculty list" };
  }
}

export async function importBulkClasses(
  classesData: unknown[],
  options?: { skipFacultySync?: boolean }
) {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/routine", authRes.user.role, "Class Routine");
    if (readOnlyErr) return { error: readOnlyErr };
  }

  if (!Array.isArray(classesData) || classesData.length === 0 || classesData.length > 50) {
    return { error: "Please provide between 1 and 50 class slots to import" };
  }

  const rl = await checkPersistentRateLimit(`class-import:${authRes.user.id}`, {
    maxRequests: 15,
    windowSeconds: 300,
  });
  if (!rl.success) return { error: `Too many import attempts. Try again in ${rl.resetInSeconds}s.` };

  const validatedClasses: Array<z.infer<typeof classSchema> & { userId: string }> = [];
  const facultySyncEntries: Array<{ courseCode: string; faculty: string | null }> = [];
  const seenBatchKeys = new Set<string>();
  for (const rawData of classesData) {
    const parsed = bulkClassItemSchema.safeParse(rawData);
    if (!parsed.success) {
      return { error: `Validation failed: ${parsed.error.issues[0].message}` };
    }
    const { facultyInitials, ...rawClassRow } = parsed.data;
    const cleanCourseCode = normalizeDisplayCourseCode(rawClassRow.courseCode).slice(0, 20);
    const classRow = {
      ...rawClassRow,
      courseCode: cleanCourseCode || rawClassRow.courseCode,
    };
    facultySyncEntries.push({
      courseCode: classRow.courseCode,
      faculty: formatTeacherLabelForSync(classRow.teacher, facultyInitials),
    });
    const batchKey = `${classRow.dayOfWeek}|${classRow.startTime}|${classRow.endTime}|${classRow.courseCode}`;
    if (seenBatchKeys.has(batchKey)) continue;
    seenBatchKeys.add(batchKey);
    validatedClasses.push({
      ...classRow,
      userId: authRes.user.id,
    });
  }

  try {
    const count = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
      const existing = await tx.classSchedule.findMany({
        where: { userId: authRes.user.id },
        select: { dayOfWeek: true, startTime: true, endTime: true, courseCode: true },
      });

      const existingKeys = new Set(
        existing.map((e) => `${e.dayOfWeek}|${e.startTime}|${e.endTime}|${e.courseCode || ""}`)
      );

      const freshToInsert = validatedClasses.filter(
        (c) => !existingKeys.has(`${c.dayOfWeek}|${c.startTime}|${c.endTime}|${c.courseCode}`)
      );

      if (freshToInsert.length === 0) return 0;

      if (existing.length + freshToInsert.length > MAX_CLASSES_PER_USER) {
        throw new Error(`LIMIT_EXCEEDED`);
      }

      const result = await tx.classSchedule.createMany({
        data: freshToInsert,
      });
      return result.count;
    });

    const facultySynced = options?.skipFacultySync
      ? { createdFaculty: 0, enrichedFaculty: 0, mappingsAdded: 0 }
      : await syncRoutineFacultyBestEffort(authRes.user.id, facultySyncEntries);

    revalidatePath("/dashboard/routine");
    revalidatePath("/dashboard");
    return { success: true, count, facultySynced };
  } catch (err) {
    if (err instanceof Error && err.message === "LIMIT_EXCEEDED") {
      return { error: `Importing these classes would exceed the ${MAX_CLASSES_PER_USER}-class limit.` };
    }
    return { error: "Failed to import classes" };
  }
}

const advisingFacultySyncSchema = z
  .array(
    z.object({
      courseCode: z.string().trim().min(3).max(40),
      faculty: z.string().trim().min(2).max(100),
    })
  )
  .min(1)
  .max(100);

/**
 * Crowdsources course -> faculty mappings from real UMS Advising Planner pastes/OCR
 * so every parsed section (not only the sections saved into Class Routine) helps
 * students discover which faculty takes which courses.
 */
export async function syncAdvisingCatalogFaculty(rawEntries: unknown): Promise<{
  ok: boolean;
  facultySynced?: ScheduleFacultySyncResult;
}> {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { ok: false };
  const { assertPageWritable } = await import("@/lib/site-config");
  if (typeof assertPageWritable === "function") {
    const readOnlyErr = await assertPageWritable("/dashboard/advising", authRes.user.role, "Advising Planner");
    if (readOnlyErr) return { ok: false };
  }

  const parsed = advisingFacultySyncSchema.safeParse(rawEntries);
  if (!parsed.success) return { ok: false };

  const rl = await checkPersistentRateLimit(`advising-faculty-sync:${authRes.user.id}`, {
    maxRequests: 20,
    windowSeconds: 3600,
  });
  if (!rl.success) return { ok: false };

  const facultySynced = await syncRoutineFacultyBestEffort(authRes.user.id, parsed.data);
  return { ok: true, facultySynced };
}
