"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";

const createAssignmentSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150, "Title is too long"),
  course: z.string().trim().max(30).optional().default(""),
  dueDateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid due date"),
});

export async function getAssignments() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const assignments = await prisma.assignment.findMany({
      where: { userId: session.user.id },
      orderBy: { dueDate: "asc" },
    });

    return {
      data: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        course: a.courseCode || "General",
        dueDate: new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Dhaka",
          year: "numeric",
          month: "short",
          day: "numeric",
        }).format(a.dueDate),
        status: a.status,
      })),
    };
  } catch (err) {
    console.error("Failed to fetch assignments", err);
    return { error: "Failed to fetch assignments" };
  }
}

export async function createAssignment(raw: {
  title: string;
  course: string;
  dueDateStr: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const parsed = createAssignmentSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid assignment input" };
    }

    // Anchor YYYY-MM-DD at noon Asia/Dhaka so timezone conversions never shift calendar day
    const dueDate = new Date(`${parsed.data.dueDateStr}T12:00:00+06:00`);
    if (Number.isNaN(dueDate.getTime()) || dueDate.toISOString().slice(0, 10) !== parsed.data.dueDateStr) {
      return { error: "Invalid due date" };
    }

    await prisma.assignment.create({
      data: {
        userId: session.user.id,
        title: parsed.data.title,
        courseCode: parsed.data.course || null,
        dueDate,
        status: "TODO",
      },
    });

    return { success: true };
  } catch {
    return { error: "Failed to create assignment" };
  }
}

export async function updateAssignmentStatus(
  id: string,
  status: "TODO" | "IN_PROGRESS" | "DONE"
) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
    if (!z.string().cuid().safeParse(id).success) return { error: "Invalid assignment ID" };
    if (!["TODO", "IN_PROGRESS", "DONE"].includes(status)) {
      return { error: "Invalid status" };
    }

    const updated = await prisma.assignment.updateMany({
      where: { id, userId: session.user.id },
      data: { status },
    });
    if (updated.count === 0) return { error: "Assignment not found" };

    return { success: true };
  } catch {
    return { error: "Failed to update status" };
  }
}

export async function deleteAssignment(id: string) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
    if (!z.string().cuid().safeParse(id).success) return { error: "Invalid assignment ID" };

    const deleted = await prisma.assignment.deleteMany({
      where: { id, userId: session.user.id },
    });
    if (deleted.count === 0) return { error: "Assignment not found" };

    return { success: true };
  } catch {
    return { error: "Failed to delete" };
  }
}
