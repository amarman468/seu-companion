"use server";

import prisma from "@/lib/prisma"
import { auth } from "@/auth"
import { z } from "zod"

// Validations
const courseGradeSchema = z.object({
  id: z.string(),
  courseName: z.string().min(1).max(100),
  credits: z.number().min(0.5).max(6),
  grade: z.string().max(5),
  gradePoint: z.number().min(0).max(4.0)
})

const semesterSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(50),
  isOpen: z.boolean(),
  courses: z.array(courseGradeSchema)
})

const syncSchema = z.array(semesterSchema)

export async function getSemesters() {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  try {
    const semesters = await prisma.semesterRecord.findMany({
      where: { userId: session.user.id },
      orderBy: { semesterNumber: 'asc' },
      include: {
        courseGrades: {
          orderBy: { courseName: 'asc' }
        }
      }
    })

    // Map DB models to client state models
    const formattedSemesters = semesters.map((s, index) => ({
      id: s.id,
      name: s.semesterName,
      isOpen: index === 0, // open first one by default
      courses: s.courseGrades.map(c => ({
        id: c.id,
        courseName: c.courseName,
        credits: c.credits,
        grade: c.grade,
        gradePoint: c.gradePoint
      }))
    }))

    return { data: formattedSemesters }
  } catch (err) {
    return { error: "Failed to fetch CGPA data" }
  }
}

export async function syncSemesters(rawData: unknown) {
  const session = await auth()
  if (!session?.user?.id) return { error: "Unauthorized" }

  const parsed = syncSchema.safeParse(rawData)
  if (!parsed.success) return { error: "Invalid data format" }

  const semesters = parsed.data

  try {
    // We do an atomic replacement for simplicity:
    // 1. Delete all existing semesters for this user (cascades to courseGrades)
    // 2. Insert the new ones
    await prisma.$transaction(async (tx) => {
      await tx.semesterRecord.deleteMany({
        where: { userId: session.user.id! }
      })

      for (let i = 0; i < semesters.length; i++) {
        const sem = semesters[i]
        
        // Calculate semester stats
        const totalCredits = sem.courses.reduce((sum, c) => sum + c.credits, 0)
        const weightedSum = sem.courses.reduce((sum, c) => sum + (c.credits * c.gradePoint), 0)
        const gpa = totalCredits > 0 ? weightedSum / totalCredits : 0

        const newSem = await tx.semesterRecord.create({
          data: {
            userId: session.user.id!,
            semesterName: sem.name,
            semesterNumber: semesters.length - i, // Rough ordering
            gpa: Number(gpa.toFixed(2)),
            totalCredits: totalCredits,
          }
        })

        if (sem.courses.length > 0) {
          await tx.courseGrade.createMany({
            data: sem.courses.map(c => ({
              semesterId: newSem.id,
              courseName: c.courseName,
              credits: c.credits,
              grade: c.grade,
              gradePoint: c.gradePoint
            }))
          })
        }
      }
    })

    return { success: true }
  } catch (err) {
    console.error(err)
    return { error: "Failed to sync CGPA data" }
  }
}
