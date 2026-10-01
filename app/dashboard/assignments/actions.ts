"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function getAssignments() {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    const assignments = await prisma.assignment.findMany({
      where: { userId: session.user.id },
      orderBy: { dueDate: "asc" }
    });

    return {
      data: assignments.map(a => ({
        id: a.id,
        title: a.title,
        course: a.courseCode || "General",
        dueDate: a.dueDate.toLocaleDateString(),
        status: a.status
      }))
    };
  } catch (err) {
    console.error("Failed to fetch assignments", err);
    return { error: "Failed to fetch assignments" };
  }
}

export async function createAssignment({ title, course, dueDateStr }: { title: string, course: string, dueDateStr: string }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    const dueDate = new Date(dueDateStr);
    
    await prisma.assignment.create({
      data: {
        userId: session.user.id,
        title,
        courseCode: course,
        dueDate,
        status: "TODO"
      }
    });

    return { success: true };
  } catch (err) {
    return { error: "Failed to create assignment" };
  }
}

export async function updateAssignmentStatus(id: string, status: "TODO" | "IN_PROGRESS" | "DONE") {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    await prisma.assignment.update({
      where: { id, userId: session.user.id }, // Ensure user owns it
      data: { status }
    });

    return { success: true };
  } catch (err) {
    return { error: "Failed to update status" };
  }
}

export async function deleteAssignment(id: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    await prisma.assignment.delete({
      where: { id, userId: session.user.id }
    });

    return { success: true };
  } catch (err) {
    return { error: "Failed to delete" };
  }
}
