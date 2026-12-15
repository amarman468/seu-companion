"use server";

import { headers } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { formatDhakaDate } from "@/lib/timezone";
import {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  type CourseFacultyReviewDetail,
  type PublicFacultyOption,
} from "@/lib/course-faculty-utils";
import { getPublicFacultyPickerList } from "@/lib/course-faculty";

const VALID_DEPT_CODES = new Set<string>(SEU_DEPARTMENTS.map((d) => d.code));

function isValidRealCourseCode(raw: string): boolean {
  const norm = normalizeCourseCodeKey(raw);
  if (norm.length < 4 || norm.length > 16) return false;
  if (isPlaceholderCourse(raw)) return false;
  // Real SEU course codes always contain letters + digits (e.g. CSE2101, BPH1102L, MAT101)
  return /^[A-Z]{2,6}\d{2,4}[A-Z]?$/.test(norm);
}

const reportSchema = z.object({
  courseCode: z
    .string()
    .trim()
    .min(4)
    .max(24)
    .refine(isValidRealCourseCode, "Invalid or placeholder course code"),
  facultyId: z.string().cuid("Invalid faculty selection"),
  programId: z.string().trim().max(32).optional(),
});

const bulkReportSchema = z
  .array(reportSchema)
  .min(1, "Select at least one course and faculty")
  .max(10, "Too many courses submitted at once");

const customFacultySchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Faculty name must be at least 3 characters")
    .max(80, "Faculty name is too long")
    .refine(
      (v) => normalizeFacultyNameKey(v).length >= 3,
      "Please enter the faculty's full name (not just a title)"
    ),
  initials: z
    .string()
    .trim()
    .max(8)
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : undefined)),
  departmentCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => VALID_DEPT_CODES.has(v), "Please select a valid SEU department"),
  designation: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => v || "Visiting / Adjunct Faculty"),
  courseCode: z
    .string()
    .trim()
    .max(24)
    .optional()
    .refine((v) => !v || isValidRealCourseCode(v), "Invalid course code"),
  programId: z.string().trim().max(32).optional(),
});

const inlineReviewSchema = z.object({
  facultyId: z.string().cuid("Invalid faculty selection"),
  courseCode: z
    .string()
    .trim()
    .max(24)
    .optional()
    .refine((v) => !v || isValidRealCourseCode(v), "Invalid course code"),
  programId: z.string().trim().max(32).optional(),
  teachingQuality: z.number().int().min(1).max(5),
  gradingFairness: z.number().int().min(1).max(5),
  helpfulness: z.number().int().min(1).max(5),
  reviewText: z
    .string()
    .trim()
    .min(20, "Review must be at least 20 characters")
    .max(2000, "Review must be under 2000 characters"),
});

async function resolveActorKey(): Promise<string> {
  const session = await auth();
  if (session?.user?.id) return `u:${session.user.id}`;
  const hdrs = await headers();
  const ip = resolveClientIp(hdrs) || "unknown";
  return `ip:${ip}`;
}

export async function recordMappingWithDedupe(
  actorKey: string,
  courseCode: string,
  facultyId: string,
  programId?: string
): Promise<{ counted: boolean }> {
  const normalizedCode = normalizeCourseCodeKey(courseCode);
  if (!normalizedCode || !isValidRealCourseCode(normalizedCode)) return { counted: false };

  // Dedupe: allow at most 1 increment per actor + courseCode + facultyId per 30 days
  const dedupe = await checkPersistentRateLimit(
    `cf-dedupe:${actorKey}:${normalizedCode}:${facultyId}`,
    { maxRequests: 1, windowSeconds: 30 * 24 * 60 * 60 }
  );
  if (!dedupe.success) {
    return { counted: false };
  }

  await prisma.courseFacultyMapping.upsert({
    where: {
      courseCode_facultyId: {
        courseCode: normalizedCode,
        facultyId,
      },
    },
    update: {
      reportCount: { increment: 1 },
      lastReportedAt: new Date(),
      ...(programId ? { programId } : {}),
    },
    create: {
      courseCode: normalizedCode,
      facultyId,
      programId: programId || null,
      reportCount: 1,
    },
  });

  return { counted: true };
}

/**
 * PUBLIC (Anyone — no login required):
 * Records which faculty taught a course when a student marks it completed on /tools/curriculum.
 */
export async function reportCourseFacultyAction(input: z.infer<typeof reportSchema>) {
  try {
    const parsed = reportSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message || "Invalid input" };
    }

    const actorKey = await resolveActorKey();
    const rate = await checkPersistentRateLimit(`cf-report:${actorKey}`, {
      maxRequests: 30,
      windowSeconds: 60 * 60,
    });
    if (!rate.success) {
      return { ok: false as const, error: "Too many submissions right now. Please try again later." };
    }

    const faculty = await prisma.faculty.findUnique({
      where: { id: parsed.data.facultyId },
      select: { id: true, name: true },
    });
    if (!faculty) {
      return { ok: false as const, error: "Selected faculty was not found." };
    }

    const { counted } = await recordMappingWithDedupe(
      actorKey,
      parsed.data.courseCode,
      faculty.id,
      parsed.data.programId
    );

    if (counted) {
      updateTag(CACHE_TAGS.courseFaculty);
    }

    return { ok: true as const, counted };
  } catch (err) {
    console.error("reportCourseFacultyAction error:", err);
    return { ok: false as const, error: "Could not save faculty selection." };
  }
}

/**
 * PUBLIC (Anyone — no login required):
 * Bulk-records faculty selections from the Semester "Mark All" modal on /tools/curriculum.
 */
export async function reportBulkCourseFacultyAction(
  items: Array<z.infer<typeof reportSchema>>
) {
  try {
    const parsed = bulkReportSchema.safeParse(items);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message || "Invalid submission" };
    }

    const actorKey = await resolveActorKey();
    // Bulk action rate limit: at most 6 semester bulk submissions per hour per actor
    const bulkRate = await checkPersistentRateLimit(`cf-bulk:${actorKey}`, {
      maxRequests: 6,
      windowSeconds: 60 * 60,
    });
    if (!bulkRate.success) {
      return { ok: false as const, error: "Too many submissions right now. Please try again later." };
    }

    const facultyIds = [...new Set(parsed.data.map((i) => i.facultyId))];
    const existing = await prisma.faculty.findMany({
      where: { id: { in: facultyIds } },
      select: { id: true },
    });
    const validIds = new Set(existing.map((f) => f.id));

    let countedTotal = 0;
    for (const item of parsed.data) {
      if (!validIds.has(item.facultyId)) continue;
      const { counted } = await recordMappingWithDedupe(
        actorKey,
        item.courseCode,
        item.facultyId,
        item.programId
      );
      if (counted) countedTotal++;
    }

    if (countedTotal > 0) {
      updateTag(CACHE_TAGS.courseFaculty);
    }

    return { ok: true as const, countedTotal };
  } catch (err) {
    console.error("reportBulkCourseFacultyAction error:", err);
    return { ok: false as const, error: "Could not save semester faculty list." };
  }
}

/**
 * PAID STUDENT PASS ONLY:
 * Lets active pass holders add a missing / visiting / adjunct faculty member into the global
 * Faculty directory (with normalized-name deduplication) so they can map courses & review them.
 */
export async function addCustomVisitingFacultyAction(
  input: z.input<typeof customFacultySchema>
): Promise<
  | { ok: true; faculty: PublicFacultyOption; alreadyExisted: boolean }
  | { ok: false; error: string; status?: number }
> {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) {
      return { ok: false, error: authRes.error, status: authRes.status };
    }

    const parsed = customFacultySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid faculty details" };
    }

    const rate = await checkPersistentRateLimit(`custom-faculty:${authRes.user.id}`, {
      maxRequests: 5,
      windowSeconds: 24 * 60 * 60,
    });
    if (!rate.success) {
      return { ok: false, error: "Daily limit reached (max 5 new faculty additions per 24h)." };
    }

    const deptMeta = SEU_DEPARTMENTS.find((d) => d.code === parsed.data.departmentCode)!;
    const deptRow = await prisma.department.upsert({
      where: { code: deptMeta.code },
      update: {},
      create: { code: deptMeta.code, name: deptMeta.name, school: deptMeta.school },
    });

    const targetNorm = normalizeFacultyNameKey(parsed.data.name);
    const existingList = await prisma.faculty.findMany({
      select: {
        id: true,
        name: true,
        initials: true,
        designation: true,
        departments: { select: { code: true } },
      },
      orderBy: { name: "asc" },
      take: 2000,
    });

    const matched = existingList.find((f) => {
      const n = normalizeFacultyNameKey(f.name);
      return n.length >= 3 && n === targetNorm;
    });

    let facultyOption: PublicFacultyOption;
    let alreadyExisted = false;

    if (matched) {
      alreadyExisted = true;
      const hasDept = matched.departments.some((d) => d.code === deptMeta.code);
      if (!hasDept) {
        await prisma.faculty.update({
          where: { id: matched.id },
          data: { departments: { connect: { id: deptRow.id } } },
        });
      }
      facultyOption = {
        id: matched.id,
        name: matched.name,
        initials: matched.initials,
        designation: matched.designation || "Faculty Member",
        departments: hasDept
          ? matched.departments.map((d) => d.code)
          : [...matched.departments.map((d) => d.code), deptMeta.code],
      };
    } else {
      const created = await prisma.faculty.create({
        data: {
          name: parsed.data.name,
          initials: parsed.data.initials || null,
          designation: parsed.data.designation,
          departments: { connect: { id: deptRow.id } },
        },
        include: { departments: { select: { code: true } } },
      });

      facultyOption = {
        id: created.id,
        name: created.name,
        initials: created.initials,
        designation: created.designation || "Visiting / Adjunct Faculty",
        departments: created.departments.map((d) => d.code),
      };
    }

    if (parsed.data.courseCode) {
      try {
        await recordMappingWithDedupe(
          `u:${authRes.user.id}`,
          parsed.data.courseCode,
          facultyOption.id,
          parsed.data.programId
        );
      } catch (mapErr) {
        console.warn("Non-fatal course mapping error after adding faculty:", mapErr);
      }
    }

    updateTag(CACHE_TAGS.faculty);
    updateTag(CACHE_TAGS.courseFaculty);
    revalidatePath("/dashboard/faculty");
    revalidatePath("/tools/curriculum");
    revalidatePath("/tools/course-catalog");

    return { ok: true, faculty: facultyOption, alreadyExisted };
  } catch (err) {
    console.error("addCustomVisitingFacultyAction error:", err);
    return { ok: false, error: "Failed to add faculty member." };
  }
}

/**
 * PAID STUDENT PASS ONLY:
 * Submits or updates a student's review for a faculty member directly from
 * `/tools/curriculum` or `/tools/course-catalog`, using row-level locking on Faculty
 * and preserving admin moderation state if a review was previously hidden.
 */
export async function submitCourseFacultyReviewAction(
  input: z.infer<typeof inlineReviewSchema>
) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) {
      return { ok: false as const, error: authRes.error, status: authRes.status };
    }

    const parsed = inlineReviewSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message || "Invalid review" };
    }

    const rate = await checkPersistentRateLimit(`faculty-review:${authRes.user.id}`, {
      maxRequests: 5,
      windowSeconds: 60 * 60,
    });
    if (!rate.success) {
      return { ok: false as const, error: "Review limit reached. Please try again later." };
    }

    const faculty = await prisma.faculty.findUnique({
      where: { id: parsed.data.facultyId },
      select: { id: true },
    });
    if (!faculty) {
      return { ok: false as const, error: "Faculty member not found." };
    }

    const normalizedCode = parsed.data.courseCode
      ? normalizeCourseCodeKey(parsed.data.courseCode)
      : null;

    await prisma.$transaction(async (tx) => {
      // Lock the Faculty row so concurrent reviews/moderation cannot cause aggregate drift
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${parsed.data.facultyId} FOR UPDATE`;

      // Do NOT force `isApproved: true` on update — preserves admin moderation decisions
      await tx.facultyReview.upsert({
        where: {
          facultyId_userId: {
            facultyId: parsed.data.facultyId,
            userId: authRes.user.id,
          },
        },
        update: {
          teachingQuality: parsed.data.teachingQuality,
          gradingFairness: parsed.data.gradingFairness,
          helpfulness: parsed.data.helpfulness,
          reviewText: parsed.data.reviewText,
          ...(normalizedCode ? { courseCode: normalizedCode } : {}),
        },
        create: {
          facultyId: parsed.data.facultyId,
          userId: authRes.user.id,
          courseCode: normalizedCode,
          teachingQuality: parsed.data.teachingQuality,
          gradingFairness: parsed.data.gradingFairness,
          helpfulness: parsed.data.helpfulness,
          reviewText: parsed.data.reviewText,
          isApproved: true,
        },
      });

      const stats = await tx.facultyReview.aggregate({
        where: { facultyId: parsed.data.facultyId, isApproved: true },
        _avg: {
          teachingQuality: true,
          gradingFairness: true,
          helpfulness: true,
        },
        _count: { _all: true },
      });

      const avgT = stats._avg.teachingQuality ?? 0;
      const avgG = stats._avg.gradingFairness ?? 0;
      const avgH = stats._avg.helpfulness ?? 0;
      const count = stats._count._all;
      const overall = count > 0 ? (avgT + avgG + avgH) / 3 : 0;

      await tx.faculty.update({
        where: { id: parsed.data.facultyId },
        data: {
          avgTeachingQuality: count > 0 ? Number(avgT.toFixed(1)) : 0,
          avgGradingFairness: count > 0 ? Number(avgG.toFixed(1)) : 0,
          avgHelpfulness: count > 0 ? Number(avgH.toFixed(1)) : 0,
          overallRating: count > 0 ? Number(overall.toFixed(1)) : 0,
          totalReviews: count,
        },
      });
    });

    if (normalizedCode) {
      try {
        await recordMappingWithDedupe(
          `u:${authRes.user.id}`,
          normalizedCode,
          parsed.data.facultyId,
          parsed.data.programId
        );
      } catch (mapErr) {
        console.warn("Non-fatal mapping error after review submit:", mapErr);
      }
    }

    updateTag(CACHE_TAGS.faculty);
    updateTag(CACHE_TAGS.courseFaculty);
    revalidatePath("/dashboard/faculty");
    revalidatePath("/tools/course-catalog");

    return { ok: true as const };
  } catch (err) {
    console.error("submitCourseFacultyReviewAction error:", err);
    return { ok: false as const, error: "Failed to submit faculty review." };
  }
}

/**
 * PAID STUDENT PASS ONLY:
 * Returns live overall ratings keyed by facultyId so active Student Pass holders
 * see star ratings right on Course Catalog faculty badges without exposing ratings to guests.
 */
export async function getPaidCourseFacultyRatingsMap(): Promise<
  | { ok: true; ratings: Record<string, { overallRating: number; totalReviews: number }> }
  | { ok: false; error: string; status?: number }
> {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) {
      return { ok: false, error: authRes.error, status: authRes.status };
    }

    const rate = await checkPersistentRateLimit(`cf-ratings:${authRes.user.id}`, {
      maxRequests: 60,
      windowSeconds: 60,
    });
    if (!rate.success) {
      return { ok: false, error: "Too many requests. Please try again shortly." };
    }

    const mappedIds = await prisma.courseFacultyMapping.findMany({
      distinct: ["facultyId"],
      select: { facultyId: true },
      orderBy: { reportCount: "desc" },
      take: 2000,
    });
    if (mappedIds.length === 0) return { ok: true, ratings: {} };

    const faculties = await prisma.faculty.findMany({
      where: { id: { in: mappedIds.map((m) => m.facultyId) } },
      select: { id: true, overallRating: true, totalReviews: true },
    });

    const ratings: Record<string, { overallRating: number; totalReviews: number }> = {};
    for (const f of faculties) {
      ratings[f.id] = { overallRating: f.overallRating, totalReviews: f.totalReviews };
    }
    return { ok: true, ratings };
  } catch (err) {
    console.error("getPaidCourseFacultyRatingsMap error:", err);
    return { ok: false, error: "Failed to load faculty ratings." };
  }
}

/**
 * PAID STUDENT PASS ONLY:
 * Returns detailed ratings + all approved student reviews for every faculty mapped to `courseCode`,
 * explicitly prioritizing reviews tagged with `courseCode` so they are never truncated past top 30.
 */
export async function getCourseFacultyReviewsAction(courseCode: string): Promise<
  | { ok: true; data: CourseFacultyReviewDetail[] }
  | { ok: false; error: string; status?: number }
> {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) {
      return { ok: false, error: authRes.error, status: authRes.status };
    }

    const rate = await checkPersistentRateLimit(`cf-reviews:${authRes.user.id}`, {
      maxRequests: 60,
      windowSeconds: 60,
    });
    if (!rate.success) {
      return { ok: false, error: "Too many requests. Please try again shortly." };
    }

    const normalizedCode = normalizeCourseCodeKey(courseCode);
    if (!normalizedCode) {
      return { ok: false, error: "Invalid course code." };
    }

    const mappings = await prisma.courseFacultyMapping.findMany({
      where: { courseCode: normalizedCode },
      include: {
        faculty: {
          include: {
            departments: { select: { code: true } },
            reviews: {
              where: { isApproved: true },
              orderBy: { createdAt: "desc" },
              take: 30,
              select: {
                id: true,
                courseCode: true,
                teachingQuality: true,
                gradingFairness: true,
                helpfulness: true,
                reviewText: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: [{ reportCount: "desc" }, { lastReportedAt: "desc" }],
      take: 15,
    });

    const facultyIds = mappings.map((m) => m.faculty.id);
    const courseSpecificReviews =
      facultyIds.length > 0
        ? await prisma.facultyReview.findMany({
            where: {
              facultyId: { in: facultyIds },
              isApproved: true,
              courseCode: normalizedCode,
            },
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              facultyId: true,
              courseCode: true,
              teachingQuality: true,
              gradingFairness: true,
              helpfulness: true,
              reviewText: true,
              createdAt: true,
            },
          })
        : [];

    const courseReviewsByFac = new Map<string, typeof courseSpecificReviews>();
    for (const r of courseSpecificReviews) {
      const list = courseReviewsByFac.get(r.facultyId) ?? [];
      list.push(r);
      courseReviewsByFac.set(r.facultyId, list);
    }

    const data: CourseFacultyReviewDetail[] = mappings.map((m) => {
      const exactList = courseReviewsByFac.get(m.faculty.id) ?? [];
      const seenIds = new Set(exactList.map((r) => r.id));
      const generalList = m.faculty.reviews.filter((r) => !seenIds.has(r.id));
      const merged = [...exactList, ...generalList].slice(0, 35);

      return {
        facultyId: m.faculty.id,
        name: m.faculty.name,
        initials: m.faculty.initials,
        designation: m.faculty.designation || "Faculty Member",
        department: m.faculty.departments.map((d) => d.code).join(", ") || "SEU",
        room: m.faculty.room,
        reportCount: m.reportCount,
        overallRating: m.faculty.overallRating,
        avgTeachingQuality: m.faculty.avgTeachingQuality,
        avgGradingFairness: m.faculty.avgGradingFairness,
        avgHelpfulness: m.faculty.avgHelpfulness,
        totalReviews: m.faculty.totalReviews,
        reviews: merged.map((r) => ({
          id: r.id,
          courseCode: r.courseCode,
          teachingQuality: r.teachingQuality,
          gradingFairness: r.gradingFairness,
          helpfulness: r.helpfulness,
          reviewText: r.reviewText,
          createdAt: formatDhakaDate(r.createdAt),
        })),
      };
    });

    return { ok: true, data };
  } catch (err) {
    console.error("getCourseFacultyReviewsAction error:", err);
    return { ok: false, error: "Failed to load faculty reviews for this course." };
  }
}

/**
 * PUBLIC (CACHED):
 * Returns the lightweight SEU faculty list on demand (e.g. when a Student Pass holder
 * opens the "Link Existing Faculty" picker inside the Course Catalog modal).
 */
export async function getPublicFacultyOptionsAction(): Promise<
  { ok: true; data: PublicFacultyOption[] } | { ok: false; error: string }
> {
  try {
    const data = await getPublicFacultyPickerList();
    return { ok: true, data };
  } catch (err) {
    console.error("getPublicFacultyOptionsAction error:", err);
    return { ok: false, error: "Could not load SEU faculty directory." };
  }
}
