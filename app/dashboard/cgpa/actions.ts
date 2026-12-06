"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  VALID_TRANSCRIPT_GRADES,
  getGradePoint,
  isNonGpaGrade,
} from "@/lib/constants";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const courseGradeSchema = z.object({
  id: z.string().max(80).optional(),
  courseName: z.string().trim().min(1, "Course name cannot be empty").max(100),
  credits: z.number().min(0).max(12),
  grade: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => (VALID_TRANSCRIPT_GRADES as readonly string[]).includes(v), {
      message: "Invalid SEU grade",
    }),
  gradePoint: z.number().min(0).max(4.0).optional(),
});

const semesterSchema = z.object({
  id: z.string().max(80).optional(),
  name: z.string().trim().min(1, "Semester name cannot be empty").max(60),
  isOpen: z.boolean().optional(),
  courses: z.array(courseGradeSchema).max(30),
});

const syncSchema = z.array(semesterSchema).max(30);

export async function getSemesters() {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };

  try {
    const [user, semesters] = await Promise.all([
      prisma.user.findUnique({
        where: { id: authRes.user.id },
        select: { name: true, studentId: true, department: { select: { name: true } } },
      }),
      prisma.semesterRecord.findMany({
        where: { userId: authRes.user.id },
        orderBy: { semesterNumber: "asc" },
        include: {
          courseGrades: {
            orderBy: { courseName: "asc" },
          },
        },
        take: 30,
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
        gradePoint: getGradePoint(c.grade),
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
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };

  const parsed = syncSchema.safeParse(rawData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid grade data format" };
  }

  const rl = await checkPersistentRateLimit(`cgpa-sync:${authRes.user.id}`, {
    maxRequests: 20,
    windowSeconds: 60,
  });
  if (!rl.success) {
    return { error: `Too many save attempts. Try again in ${rl.resetInSeconds}s.` };
  }

  const semesters = parsed.data;

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
        await tx.semesterRecord.deleteMany({
          where: { userId: authRes.user.id },
        });

        for (let i = 0; i < semesters.length; i++) {
          const sem = semesters[i];

          // Derive authoritative SEU grade points server-side and exclude non-GPA grades from denominator
          const normalizedCourses = sem.courses.map((c) => ({
            courseName: c.courseName,
            credits: c.credits,
            grade: c.grade,
            gradePoint: getGradePoint(c.grade),
          }));

          const gpaCourses = normalizedCourses.filter(
            (c) => !isNonGpaGrade(c.grade) && c.credits > 0
          );
          const totalCredits = gpaCourses.reduce((sum, c) => sum + c.credits, 0);
          const weightedSum = gpaCourses.reduce(
            (sum, c) => sum + c.credits * c.gradePoint,
            0
          );
          const gpa = totalCredits > 0 ? weightedSum / totalCredits : 0;

          const newSem = await tx.semesterRecord.create({
            data: {
              userId: authRes.user.id,
              semesterName: sem.name,
              semesterNumber: i + 1,
              gpa: Number(gpa.toFixed(2)),
              totalCredits,
            },
          });

          if (normalizedCourses.length > 0) {
            await tx.courseGrade.createMany({
              data: normalizedCourses.map((c) => ({
                semesterId: newSem.id,
                courseName: c.courseName,
                credits: c.credits,
                grade: c.grade,
                gradePoint: c.gradePoint,
              })),
            });
          }
        }
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    revalidatePath("/dashboard/cgpa");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    console.error(err);
    return { error: "Failed to sync CGPA data" };
  }
}
