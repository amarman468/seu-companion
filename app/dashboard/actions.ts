"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { getDhakaIsoDate, getDhakaNow } from "@/lib/timezone";
import { calculateExactCGPA, calculateEarnedCredits } from "@/lib/constants";

function parseScheduleTimeToMinutes(timeStr: string): number | null {
  const trimmed = (timeStr || "").trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return null;
  let hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  const period = match[3];
  if (Number.isNaN(hours) || Number.isNaN(mins) || mins > 59) return null;
  if (period) {
    if (hours < 1 || hours > 12) return null;
    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + mins;
}

export async function getDashboardStats() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    const userId = authRes.user.id;

    // 1. Today's Classes (evaluated numerically in Dhaka campus time, UTC+6)
    const { dayOfWeek: today, hour, minute } = getDhakaNow();
    const nowMinutes = hour * 60 + minute;
    const todayIso = getDhakaIsoDate();

    const [
      todayClassesRaw,
      semesters,
      pendingTasks,
      forumPosts,
      upcomingExams,
      upcomingAssignments,
      tuitionSnapshot,
    ] = await Promise.all([
        prisma.classSchedule.findMany({
          where: {
            userId,
            dayOfWeek: today,
          },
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
        prisma.studentTuitionSnapshot.findUnique({
          where: { userId },
          select: {
            semesterLabel: true,
            totalPayableBdt: true,
            totalPaidBdt: true,
            totalDueBdt: true,
            waiverPercent: true,
            syncedAt: true,
          },
        }),
      ]);

    const todayClasses = [...todayClassesRaw].sort((a, b) => {
      const aMin = parseScheduleTimeToMinutes(a.startTime) ?? 9999;
      const bMin = parseScheduleTimeToMinutes(b.startTime) ?? 9999;
      return aMin - bMin;
    });

    const nextClass =
      todayClasses.find((c) => {
        const startMin = parseScheduleTimeToMinutes(c.startTime);
        return startMin !== null && startMin > nowMinutes;
      }) ?? null;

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
        todayIso,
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
        tuitionSnapshot: tuitionSnapshot
          ? {
              semesterLabel: tuitionSnapshot.semesterLabel,
              totalPayableBdt: tuitionSnapshot.totalPayableBdt,
              totalPaidBdt: tuitionSnapshot.totalPaidBdt,
              totalDueBdt: tuitionSnapshot.totalDueBdt,
              waiverPercent: tuitionSnapshot.waiverPercent,
              syncedAt: tuitionSnapshot.syncedAt.toISOString(),
            }
          : null,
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
