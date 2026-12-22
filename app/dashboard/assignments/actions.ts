"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable } from "@/lib/site-config";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { normalizeDisplayCourseCode } from "@/lib/course-faculty-utils";

const MAX_ASSIGNMENTS_PER_USER = 200;

async function checkAssignmentsWritable(role: string): Promise<string | null> {
  if (typeof assertPageWritable !== "function") return null;
  return assertPageWritable("/dashboard/assignments", role, "Assignments");
}

const createAssignmentSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150, "Title is too long"),
  course: z.string().trim().max(30).optional().default(""),
  dueDateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid due date"),
});

export async function getAssignments() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const assignments = await prisma.assignment.findMany({
      where: { userId: authRes.user.id },
      orderBy: { dueDate: "asc" },
      take: 250,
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
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    const readOnlyErr = await checkAssignmentsWritable(authRes.user.role);
    if (readOnlyErr) return { error: readOnlyErr };

    const parsed = createAssignmentSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid assignment input" };
    }

    // Anchor YYYY-MM-DD at noon Asia/Dhaka so timezone conversions never shift calendar day
    const dueDate = new Date(`${parsed.data.dueDateStr}T12:00:00+06:00`);
    if (
      Number.isNaN(dueDate.getTime()) ||
      dueDate.toISOString().slice(0, 10) !== parsed.data.dueDateStr
    ) {
      return { error: "Invalid due date" };
    }

    const rl = await checkPersistentRateLimit(`assignment-create:${authRes.user.id}`, {
      maxRequests: 30,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };
    }

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
      const existingCount = await tx.assignment.count({
        where: { userId: authRes.user.id },
      });
      if (existingCount >= MAX_ASSIGNMENTS_PER_USER) {
        throw new Error("ASSIGNMENT_LIMIT_REACHED");
      }

      await tx.assignment.create({
        data: {
          userId: authRes.user.id,
          title: parsed.data.title,
          courseCode: parsed.data.course ? normalizeDisplayCourseCode(parsed.data.course) || null : null,
          dueDate,
          status: "TODO",
        },
      });
    });

    revalidatePath("/dashboard/assignments");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "ASSIGNMENT_LIMIT_REACHED") {
      return { error: `Maximum limit of ${MAX_ASSIGNMENTS_PER_USER} assignments reached.` };
    }
    return { error: "Failed to create assignment" };
  }
}

export async function updateAssignmentStatus(
  id: string,
  status: "TODO" | "IN_PROGRESS" | "DONE"
) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    const readOnlyErr = await checkAssignmentsWritable(authRes.user.role);
    if (readOnlyErr) return { error: readOnlyErr };
    if (!z.string().cuid().safeParse(id).success) return { error: "Invalid assignment ID" };
    if (!["TODO", "IN_PROGRESS", "DONE"].includes(status)) {
      return { error: "Invalid status" };
    }

    const rl = await checkPersistentRateLimit(`assignment-update:${authRes.user.id}`, {
      maxRequests: 60,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };
    }

    const updated = await prisma.assignment.updateMany({
      where: { id, userId: authRes.user.id },
      data: { status },
    });
    if (updated.count === 0) return { error: "Assignment not found" };

    revalidatePath("/dashboard/assignments");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to update status" };
  }
}

export async function deleteAssignment(id: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    const readOnlyErr = await checkAssignmentsWritable(authRes.user.role);
    if (readOnlyErr) return { error: readOnlyErr };
    if (!z.string().cuid().safeParse(id).success) return { error: "Invalid assignment ID" };

    const rl = await checkPersistentRateLimit(`assignment-delete:${authRes.user.id}`, {
      maxRequests: 40,
      windowSeconds: 300,
    });
    if (!rl.success) {
      return { error: `Too many requests. Try again in ${rl.resetInSeconds}s.` };
    }

    const deleted = await prisma.assignment.deleteMany({
      where: { id, userId: authRes.user.id },
    });
    if (deleted.count === 0) return { error: "Assignment not found" };

    revalidatePath("/dashboard/assignments");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to delete" };
  }
}
