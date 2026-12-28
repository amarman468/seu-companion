"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { recalculateFacultyRating } from "@/lib/faculty-rating";
import {
  normalizeCourseCodeKey,
  normalizeDisplayCourseCode,
} from "@/lib/course-faculty-utils";

const cuidSchema = z.string().cuid();

const deptInputSchema = z.object({
  id: z.string().cuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(12)
    .regex(/^[A-Z0-9]+$/, "Department code must be uppercase letters/numbers"),
  name: z.string().trim().min(2).max(160),
  school: z.string().trim().min(2).max(160),
});

const courseInputSchema = z.object({
  id: z.string().cuid().optional(),
  code: z.string().trim().min(3).max(24),
  title: z.string().trim().min(2).max(200),
  credits: z.number().min(0).max(12),
  departmentId: z.string().cuid(),
});

const facultyInputSchema = z.object({
  id: z.string().cuid().optional(),
  name: z.string().trim().min(2).max(160),
  initials: z
    .string()
    .trim()
    .toUpperCase()
    .max(16)
    .optional()
    .nullable(),
  designation: z.string().trim().min(2).max(120).optional().nullable(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email format")
    .optional()
    .nullable(),
  room: z.string().trim().max(80).optional().nullable(),
  departmentIds: z.array(z.string().cuid()).min(1).max(6),
});

function bustDirectoryCaches() {
  for (const tag of [CACHE_TAGS.faculty, CACHE_TAGS.courses, CACHE_TAGS.courseFaculty]) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside request context
    }
  }
  revalidatePath("/dashboard/faculty");
  revalidatePath("/dashboard/routine");
  revalidatePath("/tools/course-catalog");
  revalidatePath("/tools/curriculum");
  revalidatePath("/tools/cover-page");
}

// ─── Departments ────────────────────────────────────────────────────────────

export async function getAdminDepartments() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const depts = await prisma.department.findMany({
      orderBy: { code: "asc" },
      include: {
        _count: {
          select: { users: true, courses: true, faculties: true },
        },
      },
    });
    return { success: true, data: depts };
  } catch (err) {
    console.error("Failed to fetch admin departments:", err);
    return { success: false, error: "Failed to load departments." };
  }
}

export async function upsertDepartment(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = deptInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid department data" };
  }

  try {
    const { id, code, name, school } = parsed.data;
    const saved = id
      ? await prisma.department.update({
          where: { id },
          data: { code, name, school },
        })
      : await prisma.department.upsert({
          where: { code },
          update: { name, school },
          create: { code, name, school },
        });

    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: id ? "directory.department.update" : "directory.department.create",
      targetType: "Department",
      targetId: saved.id,
      summary: `${id ? "Updated" : "Saved"} department ${saved.code} — ${saved.name}`,
    });
    return { success: true, data: saved };
  } catch (err) {
    console.error("Failed to save department:", err);
    return { success: false, error: "Could not save department (check for duplicate code)." };
  }
}

export async function deleteDepartment(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid department ID" };

  try {
    const dept = await prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { users: true, courses: true, faculties: true } } },
    });
    if (!dept) return { success: false, error: "Department not found" };
    if (dept._count.users > 0 || dept._count.courses > 0 || dept._count.faculties > 0) {
      return {
        success: false,
        error: `Cannot delete ${dept.code}: still linked to ${dept._count.users} users, ${dept._count.courses} courses, and ${dept._count.faculties} faculty.`,
      };
    }

    await prisma.department.delete({ where: { id } });
    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.department.delete",
      targetType: "Department",
      targetId: id,
      summary: `Deleted department ${dept.code}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to delete department:", err);
    return { success: false, error: "Failed to delete department." };
  }
}

// ─── Courses ────────────────────────────────────────────────────────────────

export async function getAdminCourses(options?: { search?: string; departmentCode?: string }) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const search = options?.search?.trim() || "";
  const departmentCode = options?.departmentCode?.trim() || "";

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { code: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
    ];
  }
  if (departmentCode && departmentCode !== "ALL") {
    where.department = { code: departmentCode };
  }

  try {
    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        include: { department: { select: { id: true, code: true, name: true } } },
        orderBy: { code: "asc" },
        take: 150,
      }),
      prisma.course.count({ where }),
    ]);

    return { success: true, data: courses, total };
  } catch (err) {
    console.error("Failed to fetch admin courses:", err);
    return { success: false, error: "Failed to load courses." };
  }
}

export async function upsertCourse(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = courseInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid course fields" };
  }

  const normalizedCode = normalizeDisplayCourseCode(parsed.data.code) || parsed.data.code.toUpperCase();

  try {
    const saved = parsed.data.id
      ? await prisma.course.update({
          where: { id: parsed.data.id },
          data: {
            code: normalizedCode,
            title: parsed.data.title,
            credits: parsed.data.credits,
            departmentId: parsed.data.departmentId,
          },
        })
      : await prisma.course.upsert({
          where: { code: normalizedCode },
          update: {
            title: parsed.data.title,
            credits: parsed.data.credits,
            departmentId: parsed.data.departmentId,
          },
          create: {
            code: normalizedCode,
            title: parsed.data.title,
            credits: parsed.data.credits,
            departmentId: parsed.data.departmentId,
          },
        });

    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: parsed.data.id ? "directory.course.update" : "directory.course.create",
      targetType: "Course",
      targetId: saved.id,
      summary: `${parsed.data.id ? "Updated" : "Saved"} course ${saved.code} — ${saved.title}`,
    });
    return { success: true, data: saved };
  } catch (err) {
    console.error("Failed to save course:", err);
    return { success: false, error: "Could not save course (check for duplicate course code)." };
  }
}

export async function deleteCourse(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid course ID" };

  try {
    const existing = await prisma.course.findUnique({ where: { id }, select: { code: true } });
    if (!existing) return { success: false, error: "Course not found" };

    await prisma.course.delete({ where: { id } });
    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.course.delete",
      targetType: "Course",
      targetId: id,
      summary: `Deleted course ${existing.code}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to delete course:", err);
    return { success: false, error: "Failed to delete course." };
  }
}

// ─── Faculty & Course Mappings ──────────────────────────────────────────────

export async function getAdminFaculty(options?: { search?: string; departmentCode?: string }) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const search = options?.search?.trim() || "";
  const departmentCode = options?.departmentCode?.trim() || "";

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { initials: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { room: { contains: search, mode: "insensitive" } },
    ];
  }
  if (departmentCode && departmentCode !== "ALL") {
    where.departments = { some: { code: departmentCode } };
  }

  try {
    const [faculty, total] = await Promise.all([
      prisma.faculty.findMany({
        where,
        include: {
          departments: { select: { id: true, code: true, name: true } },
          courseMappings: {
            select: { id: true, courseCode: true, reportCount: true },
            orderBy: { courseCode: "asc" },
            take: 30,
          },
          _count: { select: { reviews: true, courseMappings: true } },
        },
        orderBy: [{ name: "asc" }],
        take: 120,
      }),
      prisma.faculty.count({ where }),
    ]);

    return { success: true, data: faculty, total };
  } catch (err) {
    console.error("Failed to load admin faculty:", err);
    return { success: false, error: "Failed to load faculty directory." };
  }
}

export async function upsertFaculty(raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const parsed = facultyInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid faculty details" };
  }

  const d = parsed.data;
  const basePayload = {
    name: d.name,
    initials: d.initials?.trim() || null,
    designation: d.designation?.trim() || null,
    email: d.email?.trim() || null,
    room: d.room?.trim() || null,
  };

  try {
    const saved = d.id
      ? await prisma.faculty.update({
          where: { id: d.id },
          data: {
            ...basePayload,
            departments: { set: d.departmentIds.map((deptId) => ({ id: deptId })) },
          },
        })
      : await prisma.faculty.create({
          data: {
            ...basePayload,
            departments: { connect: d.departmentIds.map((deptId) => ({ id: deptId })) },
          },
        });

    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: d.id ? "directory.faculty.update" : "directory.faculty.create",
      targetType: "Faculty",
      targetId: saved.id,
      summary: `${d.id ? "Updated" : "Added"} faculty ${saved.name}${saved.initials ? ` [${saved.initials}]` : ""}`,
    });
    return { success: true, data: saved };
  } catch (err) {
    console.error("Failed to save faculty:", err);
    return { success: false, error: "Failed to save faculty record." };
  }
}

export async function deleteFaculty(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid faculty ID" };

  try {
    const existing = await prisma.faculty.findUnique({ where: { id }, select: { name: true } });
    if (!existing) return { success: false, error: "Faculty member not found" };

    await prisma.faculty.delete({ where: { id } });
    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.faculty.delete",
      targetType: "Faculty",
      targetId: id,
      summary: `Deleted faculty ${existing.name}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to delete faculty:", err);
    return { success: false, error: "Failed to delete faculty member." };
  }
}

export async function mergeFacultyRecords(sourceId: string, targetId: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(sourceId).success || !cuidSchema.safeParse(targetId).success) {
    return { success: false, error: "Invalid faculty IDs" };
  }
  if (sourceId === targetId) {
    return { success: false, error: "Source and target faculty must be different" };
  }

  try {
    const merged = await prisma.$transaction(async (tx) => {
      // Lock both Faculty rows in deterministic ID order to prevent AB-BA deadlocks.
      const [firstId, secondId] = [sourceId, targetId].sort();
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${firstId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${secondId} FOR UPDATE`;

      const [source, target] = await Promise.all([
        tx.faculty.findUnique({
          where: { id: sourceId },
          include: { departments: { select: { id: true } } },
        }),
        tx.faculty.findUnique({
          where: { id: targetId },
          include: { departments: { select: { id: true } } },
        }),
      ]);
      if (!source || !target) throw new Error("FACULTY_NOT_FOUND");

      // Re-link course mappings (merge reportCount on collision)
      const sourceMappings = await tx.courseFacultyMapping.findMany({
        where: { facultyId: sourceId },
      });
      for (const m of sourceMappings) {
        await tx.courseFacultyMapping.upsert({
          where: {
            courseCode_facultyId: { courseCode: m.courseCode, facultyId: targetId },
          },
          update: { reportCount: { increment: m.reportCount } },
          create: {
            courseCode: m.courseCode,
            facultyId: targetId,
            reportCount: m.reportCount,
          },
        });
      }

      // Move reviews cleanly without violating unique (facultyId, userId)
      const existingTargetReviewers = new Set(
        (
          await tx.facultyReview.findMany({
            where: { facultyId: targetId },
            select: { userId: true },
          })
        ).map((r) => r.userId)
      );
      const sourceReviews = await tx.facultyReview.findMany({
        where: { facultyId: sourceId },
        select: { id: true, userId: true },
      });
      const movableIds = sourceReviews
        .filter((r) => !existingTargetReviewers.has(r.userId))
        .map((r) => r.id);
      if (movableIds.length > 0) {
        await tx.facultyReview.updateMany({
          where: { id: { in: movableIds } },
          data: { facultyId: targetId },
        });
      }

      const targetDeptIds = new Set(target.departments.map((d) => d.id));
      const newDeptConnects = source.departments
        .filter((d) => !targetDeptIds.has(d.id))
        .map((d) => ({ id: d.id }));

      // Delete source FIRST to release Faculty.email unique constraint before backfilling target
      await tx.faculty.delete({ where: { id: sourceId } });

      // Backfill blank metadata & merge department affiliations on target from source
      await tx.faculty.update({
        where: { id: targetId },
        data: {
          initials: target.initials || source.initials,
          email: target.email || source.email,
          room: target.room || source.room,
          designation: target.designation || source.designation,
          photoUrl: target.photoUrl || source.photoUrl,
          ...(newDeptConnects.length > 0 ? { departments: { connect: newDeptConnects } } : {}),
        },
      });

      await recalculateFacultyRating(tx, targetId);
      return { sourceName: source.name, targetName: target.name };
    });

    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.faculty.merge",
      targetType: "Faculty",
      targetId,
      summary: `Merged duplicate faculty "${merged.sourceName}" into "${merged.targetName}"`,
    });
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "FACULTY_NOT_FOUND") {
      return { success: false, error: "One or both faculty records not found" };
    }
    console.error("Failed to merge faculty:", err);
    return { success: false, error: "Failed to merge faculty records." };
  }
}

export async function addCourseFacultyMapping(facultyId: string, rawCourseCode: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(facultyId).success) return { success: false, error: "Invalid faculty ID" };

  const courseCode = normalizeCourseCodeKey(rawCourseCode);
  if (!courseCode || courseCode.length < 4 || courseCode.length > 16) {
    return { success: false, error: "Enter a valid course code (e.g. CSE261)" };
  }

  try {
    const saved = await prisma.courseFacultyMapping.upsert({
      where: { courseCode_facultyId: { courseCode, facultyId } },
      update: { reportCount: { increment: 1 } },
      create: { courseCode, facultyId },
    });
    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.mapping.add",
      targetType: "CourseFacultyMapping",
      targetId: saved.id,
      summary: `Linked course ${courseCode} to faculty ${facultyId}`,
    });
    return { success: true, data: saved };
  } catch (err) {
    console.error("Failed to link course to faculty:", err);
    return { success: false, error: "Failed to add course mapping." };
  }
}

export async function deleteCourseFacultyMapping(mappingId: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(mappingId).success) {
    return { success: false, error: "Invalid mapping ID" };
  }

  try {
    const deleted = await prisma.courseFacultyMapping.delete({ where: { id: mappingId } });
    bustDirectoryCaches();
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "directory.mapping.delete",
      targetType: "CourseFacultyMapping",
      targetId: mappingId,
      summary: `Removed course mapping ${deleted.courseCode} from faculty ${deleted.facultyId}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to remove course mapping:", err);
    return { success: false, error: "Failed to remove course mapping." };
  }
}
