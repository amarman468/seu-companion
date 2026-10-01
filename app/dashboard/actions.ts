"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function getDashboardStats() {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };
    const userId = session.user.id;

    // 1. Next Class
    const today = new Date().getDay();
    const nowHour = new Date().getHours();
    const nowMin = new Date().getMinutes();
    const nowTimeStr = `${nowHour.toString().padStart(2, "0")}:${nowMin.toString().padStart(2, "0")}`;

    const nextClass = await prisma.classSchedule.findFirst({
      where: {
        userId,
        dayOfWeek: today,
        startTime: { gt: nowTimeStr }
      },
      orderBy: { startTime: "asc" }
    });

    let nextClassData = null;
    if (nextClass) {
      nextClassData = {
        course: nextClass.courseName || nextClass.courseCode || "Class",
        room: nextClass.room || "TBA",
        time: nextClass.startTime
      };
    }

    // 2. Current CGPA
    const semesters = await prisma.semesterRecord.findMany({
      where: { userId }
    });
    
    let cgpaData = null;
    if (semesters.length > 0) {
      let totalPoints = 0;
      let totalCredits = 0;
      semesters.forEach(s => {
        if (s.gpa && s.totalCredits) {
          totalPoints += (s.gpa * s.totalCredits);
          totalCredits += s.totalCredits;
        }
      });
      const cgpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : "0.00";
      cgpaData = {
        value: cgpa,
        credits: totalCredits
      };
    }

    // 3. Pending Tasks
    const pendingTasks = await prisma.assignment.count({
      where: { userId, status: { not: "DONE" } }
    });

    // 4. Forum Posts
    const forumPosts = await prisma.post.count({
      where: { userId }
    });

    return {
      data: {
        nextClass: nextClassData,
        cgpa: cgpaData,
        pendingTasks,
        forumPosts
      }
    };

  } catch (err) {
    console.error("Failed to fetch dashboard stats", err);
    return { error: "Failed to fetch stats" };
  }
}
