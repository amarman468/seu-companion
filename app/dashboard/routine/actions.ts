"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";

const classBaseSchema = z.object({
  courseCode: z.string().trim().min(1, "Course code is required").max(20),
  courseName: z.string().trim().min(1, "Course name is required").max(100),
  teacher: z.string().trim().max(100).optional().nullable(),
  room: z.string().trim().max(50).optional().nullable(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid start time format"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid end time format"),
  color: z.string().max(20).optional().default("#3b82f6"),
  alarmEnabled: z.boolean().optional().default(true),
  alarmMinutesBefore: z.number().int().min(0).max(120).optional().default(15),
});

const classSchema = classBaseSchema.refine((d) => d.endTime > d.startTime, {
  message: "End time must be later than start time",
});

export async function getClasses() {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

  try {
    const classes = await prisma.classSchedule.findMany({
      where: { userId: session.user.id },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
    return { data: classes };
  } catch {
    return { error: "Failed to fetch classes" };
  }
}

export async function addClass(rawData: unknown) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

  const parsed = classSchema.safeParse(rawData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    const newClass = await prisma.classSchedule.create({
      data: {
        ...parsed.data,
        userId: session.user.id,
      },
    });
    return { success: true, data: newClass };
  } catch {
    return { error: "Failed to add class" };
  }
}

export async function updateClass(id: string, rawData: unknown) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
  if (!z.string().cuid().safeParse(id).success) return { error: "Invalid class ID" };

  const parsed = classSchema.safeParse(rawData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    const existing = await prisma.classSchedule.findUnique({ where: { id } });
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Class not found or unauthorized" };
    }

    const updatedClass = await prisma.classSchedule.update({
      where: { id },
      data: parsed.data,
    });
    return { success: true, data: updatedClass };
  } catch {
    return { error: "Failed to update class" };
  }
}

export async function toggleClassAlarm(id: string, alarmEnabled: boolean) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
  if (!z.string().cuid().safeParse(id).success || typeof alarmEnabled !== "boolean") return { error: "Invalid alarm update" };

  try {
    const existing = await prisma.classSchedule.findUnique({ where: { id } });
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Class not found or unauthorized" };
    }

    const updated = await prisma.classSchedule.update({
      where: { id },
      data: { alarmEnabled },
    });
    return { success: true, data: updated };
  } catch {
    return { error: "Failed to toggle alarm" };
  }
}

export async function deleteClass(id: string) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
  if (!z.string().cuid().safeParse(id).success) return { error: "Invalid class ID" };

  try {
    const existing = await prisma.classSchedule.findUnique({ where: { id } });
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Class not found or unauthorized" };
    }

    await prisma.classSchedule.delete({ where: { id } });
    return { success: true };
  } catch {
    return { error: "Failed to delete class" };
  }
}

export async function getCourses() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { departmentId: true },
    });
    const departmentId = user?.departmentId || undefined;

    const courses = await prisma.course.findMany({
      where: departmentId ? { departmentId } : undefined,
      orderBy: { code: "asc" },
    });
    return { data: courses };
  } catch {
    return { error: "Failed to fetch courses" };
  }
}

export async function getFacultyList() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const faculty = await prisma.faculty.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        designation: true,
        photoUrl: true,
      },
    });
    return { data: faculty };
  } catch {
    return { error: "Failed to fetch faculty list" };
  }
}

export async function importBulkClasses(classesData: unknown[]) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

  if (!Array.isArray(classesData) || classesData.length === 0 || classesData.length > 50) {
    return { error: "Please provide between 1 and 50 class slots to import" };
  }

  const validatedClasses: Array<z.infer<typeof classSchema> & { userId: string }> = [];
  for (const rawData of classesData) {
    const parsed = classSchema.safeParse(rawData);
    if (!parsed.success) {
      return { error: `Validation failed: ${parsed.error.issues[0].message}` };
    }
    validatedClasses.push({
      ...parsed.data,
      userId: session.user.id,
    });
  }

  try {
    // Deduplicate against existing user classes so repeated saves don't create duplicates
    const existing = await prisma.classSchedule.findMany({
      where: { userId: session.user.id },
      select: { dayOfWeek: true, startTime: true, endTime: true, courseCode: true },
    });
    const existingKeys = new Set(
      existing.map((e) => `${e.dayOfWeek}|${e.startTime}|${e.endTime}|${e.courseCode || ""}`)
    );

    const freshToInsert = validatedClasses.filter(
      (c) => !existingKeys.has(`${c.dayOfWeek}|${c.startTime}|${c.endTime}|${c.courseCode}`)
    );

    if (freshToInsert.length === 0) {
      return { success: true, count: 0 };
    }

    const result = await prisma.classSchedule.createMany({
      data: freshToInsert,
    });
    return { success: true, count: result.count };
  } catch {
    return { error: "Failed to import classes" };
  }
}
