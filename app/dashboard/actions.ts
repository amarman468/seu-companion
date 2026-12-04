"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { getDhakaNow } from "@/lib/timezone";

export async function getDashboardStats() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
    const userId = session.user.id;

    // 1. Next Class (evaluated in Dhaka campus time, UTC+6)
    const { dayOfWeek: today, timeStr: nowTimeStr } = getDhakaNow();

    const [nextClass, semesters, pendingTasks, forumPosts] = await Promise.all([
      prisma.classSchedule.findFirst({
        where: {
          userId,
          dayOfWeek: today,
          startTime: { gt: nowTimeStr },
        },
        orderBy: { startTime: "asc" },
      }),
      prisma.semesterRecord.findMany({
        where: { userId },
        include: { courseGrades: true },
      }),
      prisma.assignment.count({
        where: { userId, status: { not: "DONE" } },
      }),
      prisma.post.count({
        where: { userId },
      }),
    ]);

    const nextClassData = nextClass
      ? {
          course: nextClass.courseName || nextClass.courseCode || "Class",
          room: nextClass.room || "TBA",
          time: nextClass.startTime,
        }
      : null;

    // 2. Current CGPA (exact course-weighted sum; handles 0.00 GPA semesters accurately)
    let cgpaData = null;
    if (semesters.length > 0) {
      let totalPoints = 0;
      let totalCredits = 0;
      for (const s of semesters) {
        if (s.courseGrades.length > 0) {
          for (const c of s.courseGrades) {
            totalPoints += c.credits * c.gradePoint;
            totalCredits += c.credits;
          }
        } else if (s.gpa !== null && s.totalCredits > 0) {
          totalPoints += s.gpa * s.totalCredits;
          totalCredits += s.totalCredits;
        }
      }
      const cgpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : "0.00";
      cgpaData = {
        value: cgpa,
        credits: totalCredits,
      };
    }

    return {
      data: {
        nextClass: nextClassData,
        cgpa: cgpaData,
        pendingTasks,
        forumPosts,
      },
    };
  } catch (err) {
    console.error("Failed to fetch dashboard stats", err);
    return { error: "Failed to fetch stats" };
  }
}
