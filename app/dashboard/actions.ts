"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getDhakaIsoDate, getDhakaNow } from "@/lib/timezone";
import { calculateExactCGPA, calculateEarnedCredits } from "@/lib/constants";

export async function getDashboardStats() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    const userId = authRes.user.id;

    // 1. Next Class (evaluated in Dhaka campus time, UTC+6)
    const { dayOfWeek: today, timeStr: nowTimeStr } = getDhakaNow();
    const todayIso = getDhakaIsoDate();

    const [
      nextClass,
      todayClasses,
      semesters,
      pendingTasks,
      forumPosts,
      upcomingExams,
      upcomingAssignments,
    ] = await Promise.all([
        prisma.classSchedule.findFirst({
          where: {
            userId,
            dayOfWeek: today,
            startTime: { gt: nowTimeStr },
          },
          orderBy: { startTime: "asc" },
        }),
        prisma.classSchedule.findMany({
          where: {
            userId,
            dayOfWeek: today,
          },
          orderBy: { startTime: "asc" },
          select: {
            id: true,
            courseCode: true,
            courseName: true,
            room: true,
            teacher: true,
            startTime: true,
            endTime: true,
          },
        }),
        prisma.semesterRecord.findMany({
          where: { userId },
          include: { courseGrades: true },
          orderBy: { semesterNumber: "asc" },
          take: 30,
        }),
        prisma.assignment.count({
          where: { userId, status: { not: "DONE" } },
        }),
        prisma.post.count({
          where: { userId },
        }),
        prisma.examSchedule.findMany({
          where: { userId, date: { gte: todayIso } },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
          take: 3,
          select: { id: true, courseCode: true, examType: true, date: true, startTime: true, room: true },
        }),
        prisma.assignment.findMany({
          where: { userId, status: { not: "DONE" } },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 3,
          select: { id: true, title: true, courseCode: true, dueDate: true, status: true },
        }),
      ]);

    const nextClassData = nextClass
      ? {
          course: nextClass.courseName || nextClass.courseCode || "Class",
          room: nextClass.room || "TBA",
          time: nextClass.startTime,
        }
      : null;

    // 2. Current CGPA (retake-aware exact course-weighted sum)
    let cgpaData = null;
    if (semesters.length > 0) {
      const normalized = semesters.map((s) => ({
        courses: s.courseGrades.map((c) => ({
          courseName: c.courseName,
          credits: c.credits,
          grade: c.grade,
          gradePoint: c.gradePoint,
        })),
      }));
      const cgpa = calculateExactCGPA(normalized).toFixed(2);
      const earnedCredits = calculateEarnedCredits(normalized);
      cgpaData = {
        value: cgpa,
        credits: earnedCredits,
      };
    }

    return {
      data: {
        nextClass: nextClassData,
        todayClasses: todayClasses.map((c) => ({
          id: c.id,
          courseCode: c.courseCode,
          courseName: c.courseName,
          room: c.room || "TBA",
          teacher: c.teacher || "TBA",
          startTime: c.startTime,
          endTime: c.endTime,
        })),
        cgpa: cgpaData,
        pendingTasks,
        forumPosts,
        upcomingExams,
        upcomingAssignments: upcomingAssignments.map((a) => ({
          id: a.id,
          title: a.title,
          courseCode: a.courseCode,
          dueDate: a.dueDate ? getDhakaIsoDate(a.dueDate) : null,
          status: a.status,
        })),
      },
    };
  } catch (err) {
    console.error("Failed to fetch dashboard stats", err);
    return { error: "Failed to fetch stats" };
  }
}

/**
 * Lightweight 1-query helper for DashboardLayout's notification bell dot
 * (avoids re-running all 6 heavy dashboard queries on every dashboard mount).
 */
export async function getPendingAssignmentCount() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { count: 0 };
    const count = await prisma.assignment.count({
      where: { userId: authRes.user.id, status: { not: "DONE" } },
    });
    return { count };
  } catch {
    return { count: 0 };
  }
}
