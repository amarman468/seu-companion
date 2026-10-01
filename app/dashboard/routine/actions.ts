"use server";

import prisma from "@/lib/prisma"
import { auth } from "@/auth"
import { z } from "zod"

// Validations
const classSchema = z.object({
  courseCode: z.string().min(1, "Course code is required").max(20),
  courseName: z.string().min(1, "Course name is required").max(100),
  teacher: z.string().max(100).optional().nullable(),
  room: z.string().max(50).optional().nullable(),
  dayOfWeek: z.number().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
  color: z.string().max(20).optional().default("#3b82f6"),
  alarmEnabled: z.boolean().optional().default(true),
  alarmMinutesBefore: z.number().min(0).max(120).optional().default(15)
})

export async function getClasses() {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  try {
    const classes = await prisma.classSchedule.findMany({
      where: { userId: session.user.id },
      orderBy: [
        { dayOfWeek: 'asc' },
        { startTime: 'asc' }
      ]
    })
    return { data: classes }
  } catch {
    return { error: "Failed to fetch classes" }
  }
}

export async function addClass(rawData: unknown) {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  const parsed = classSchema.safeParse(rawData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  try {
    const newClass = await prisma.classSchedule.create({
      data: {
        ...parsed.data,
        userId: session.user.id
      }
    })
    return { success: true, data: newClass }
  } catch {
    return { error: "Failed to add class" }
  }
}

export async function updateClass(id: string, rawData: unknown) {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  const parsed = classSchema.safeParse(rawData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  try {
    // Check ownership
    const existing = await prisma.classSchedule.findUnique({ where: { id } })
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Class not found or unauthorized" }
    }

    const updatedClass = await prisma.classSchedule.update({
      where: { id },
      data: parsed.data
    })
    return { success: true, data: updatedClass }
  } catch {
    return { error: "Failed to update class" }
  }
}

export async function deleteClass(id: string) {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  try {
    // Check ownership before deleting
    const existing = await prisma.classSchedule.findUnique({ where: { id } })
    if (!existing || existing.userId !== session.user.id) {
      return { error: "Class not found or unauthorized" }
    }

    await prisma.classSchedule.delete({ where: { id } })
    return { success: true }
  } catch {
    return { error: "Failed to delete class" }
  }
}

export async function getCourses() {
  try {
    const session = await auth()
    let departmentId: string | undefined

    // If user is logged in, get their department
    if (session?.user?.id) {
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { departmentId: true }
      })
      departmentId = user?.departmentId || undefined
    }

    // Filter courses by user's department if they have one
    const courses = await prisma.course.findMany({
      where: departmentId ? { departmentId } : undefined,
      orderBy: { code: 'asc' }
    })
    return { data: courses }
  } catch {
    return { error: "Failed to fetch courses" }
  }
}

export async function getFacultyList() {
  try {
    const faculty = await prisma.faculty.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        designation: true,
        photoUrl: true,
      }
    })
    return { data: faculty }
  } catch {
    return { error: "Failed to fetch faculty list" }
  }
}

export async function importBulkClasses(classesData: unknown[]) {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  const validatedClasses = []
  for (const rawData of classesData) {
    const parsed = classSchema.safeParse(rawData)
    if (!parsed.success) return { error: `Validation failed: ${parsed.error.issues[0].message}` }
    validatedClasses.push({
      ...parsed.data,
      userId: session.user.id
    })
  }

  try {
    const result = await prisma.classSchedule.createMany({
      data: validatedClasses
    })
    return { success: true, count: result.count }
  } catch {
    return { error: "Failed to import classes" }
  }
}
