"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";

const courseGradeSchema = z.object({
  id: z.string(),
  courseName: z.string().trim().min(1, "Course name cannot be empty").max(100),
  credits: z.number().min(0.25).max(12),
  grade: z.string().trim().min(1).max(5),
  gradePoint: z.number().min(0).max(4.0),
});

const semesterSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, "Semester name cannot be empty").max(60),
  isOpen: z.boolean().optional(),
  courses: z.array(courseGradeSchema).max(30),
});

const syncSchema = z.array(semesterSchema).max(30);

export async function getSemesters() {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

  try {
    const [user, semesters] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, studentId: true, department: { select: { name: true } } },
      }),
      prisma.semesterRecord.findMany({
        where: { userId: session.user.id },
        orderBy: { semesterNumber: "asc" },
        include: {
          courseGrades: {
            orderBy: { courseName: "asc" },
          },
        },
      }),
    ]);

    const formattedSemesters = semesters.map((s, index) => ({
      id: s.id,
      name: s.semesterName,
      isOpen: index === 0,
      courses: s.courseGrades.map((c) => ({
        id: c.id,
        courseName: c.courseName,
        credits: c.credits,
        grade: c.grade,
        gradePoint: c.gradePoint,
      })),
    }));

    return {
      data: formattedSemesters,
      student: {
        name: user?.name || "Student",
        studentId: user?.studentId || "N/A",
        department: user?.department?.name || "General Academic",
      },
    };
  } catch {
    return { error: "Failed to fetch CGPA data" };
  }
}

export async function syncSemesters(rawData: unknown) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

  const parsed = syncSchema.safeParse(rawData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid grade data format" };
  }

  const semesters = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${session.user.id} FOR UPDATE`;
      await tx.semesterRecord.deleteMany({
        where: { userId: session.user.id },
      });

      for (let i = 0; i < semesters.length; i++) {
        const sem = semesters[i];

        const totalCredits = sem.courses.reduce((sum, c) => sum + c.credits, 0);
        const weightedSum = sem.courses.reduce((sum, c) => sum + c.credits * c.gradePoint, 0);
        const gpa = totalCredits > 0 ? weightedSum / totalCredits : 0;

        const newSem = await tx.semesterRecord.create({
          data: {
            userId: session.user.id,
            semesterName: sem.name,
            // Preserve exact array order (1..N) so orderBy: { semesterNumber: 'asc' } never flips
            semesterNumber: i + 1,
            gpa: Number(gpa.toFixed(2)),
            totalCredits,
          },
        });

        if (sem.courses.length > 0) {
          await tx.courseGrade.createMany({
            data: sem.courses.map((c) => ({
              semesterId: newSem.id,
              courseName: c.courseName,
              credits: c.credits,
              grade: c.grade,
              gradePoint: c.gradePoint,
            })),
          });
        }
      }
    }, { maxWait: 10_000, timeout: 20_000 });

    return { success: true };
  } catch (err) {
    console.error(err);
    return { error: "Failed to sync CGPA data" };
  }
}
