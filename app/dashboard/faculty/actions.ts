"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { getLiveUiConfig } from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { formatDhakaDate } from "@/lib/timezone";
import { isValidRealCourseCode } from "@/lib/course-faculty";
import { normalizeCourseCodeKey } from "@/lib/course-faculty-utils";
import { recordMappingWithDedupe } from "@/lib/course-faculty";

const cuidSchema = z.string().cuid();

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      const cfg = await getLiveUiConfig();
      if (cfg?.modules && cfg?.pageOverrides) return cfg;
    }
  } catch {
    // Fallback gracefully if site-config is mocked or temporarily unavailable
  }
  return DEFAULT_UI_CONFIG;
}

const getCachedFacultyDirectory = unstable_cache(
  async () => {
    const faculty = await prisma.faculty.findMany({
      include: {
        departments: {
          select: { code: true },
        },
        courseMappings: {
          select: {
            courseCode: true,
            reportCount: true,
          },
          orderBy: [{ reportCount: "desc" }, { lastReportedAt: "desc" }],
          take: 50,
        },
      },
      orderBy: [{ overallRating: "desc" }, { name: "asc" }],
      take: 2000,
    });

    return faculty.map((f) => ({
      id: f.id,
      name: f.name,
      designation: f.designation || "Faculty Member",
      initials: f.initials,
      room: f.room,
      email: f.email,
      department: f.departments.map((d) => d.code).join(", ") || "General",
      photoUrl: f.photoUrl,
      avgTeachingQuality: f.avgTeachingQuality,
      avgGradingFairness: f.avgGradingFairness,
      avgHelpfulness: f.avgHelpfulness,
      overallRating: f.overallRating,
      totalReviews: f.totalReviews,
      coursesTaught: f.courseMappings.map((m) => ({
        courseCode: m.courseCode,
        reportCount: m.reportCount,
      })),
    }));
  },
  ["faculty-directory-v3"],
  { tags: [CACHE_TAGS.faculty, CACHE_TAGS.courseFaculty], revalidate: 300 }
);

export async function getFacultyList() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const data = await getCachedFacultyDirectory();
    return { data };
  } catch (err: unknown) {
    console.error("Failed to fetch faculty:", err);
    return { error: "Failed to fetch faculty" };
  }
}

const reviewSchema = z.object({
  facultyId: z.string().cuid("Invalid faculty ID"),
  courseCode: z.string().trim().max(24).optional(),
  teachingQuality: z.number().int().min(1).max(5),
  gradingFairness: z.number().int().min(1).max(5),
  helpfulness: z.number().int().min(1).max(5),
  reviewText: z.string().trim().min(20, "Review must be at least 20 characters").max(2000),
  isAnonymous: z.boolean().optional(),
});

export async function submitReview(data: z.infer<typeof reviewSchema>) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/faculty"]?.isReadOnly) {
      return { error: "Faculty Reviews is currently set to read-only by Campus Admin." };
    }

    const parsed = reviewSchema.safeParse(data);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid input" };
    }

    if (
      !isAdmin &&
      !ui.modules.faculty.allowAnonymousReviews &&
      parsed.data.isAnonymous === true
    ) {
      return {
        error:
          "Anonymous faculty reviews are currently disabled by Campus Admin. Submit with your verified student identity instead.",
      };
    }

    const { facultyId, courseCode, teachingQuality, gradingFairness, helpfulness, reviewText } =
      parsed.data;
    const rawNormCode = courseCode ? normalizeCourseCodeKey(courseCode) : "";
    const normalizedCourseCode =
      rawNormCode && isValidRealCourseCode(rawNormCode) ? rawNormCode : null;
    const rateLimit = await checkPersistentRateLimit(`faculty-review:${authRes.user.id}`, {
      maxRequests: 5,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Review limit reached. Try again later." };

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${facultyId} FOR UPDATE`;
      // Allow updating an existing review seamlessly while preserving admin moderation state
      await tx.facultyReview.upsert({
        where: {
          facultyId_userId: {
            facultyId,
            userId: authRes.user.id,
          },
        },
        update: {
          teachingQuality,
          gradingFairness,
          helpfulness,
          reviewText,
          ...(normalizedCourseCode ? { courseCode: normalizedCourseCode } : {}),
        },
        create: {
          facultyId,
          userId: authRes.user.id,
          courseCode: normalizedCourseCode,
          teachingQuality,
          gradingFairness,
          helpfulness,
          reviewText,
          isApproved: true,
        },
      });

      const stats = await tx.facultyReview.aggregate({
        where: { facultyId, isApproved: true },
        _avg: {
          teachingQuality: true,
          gradingFairness: true,
          helpfulness: true,
        },
        _count: { _all: true },
      });

      const count = stats._count._all;
      const rawT = stats._avg.teachingQuality ?? 0;
      const rawG = stats._avg.gradingFairness ?? 0;
      const rawH = stats._avg.helpfulness ?? 0;

      await tx.faculty.update({
        where: { id: facultyId },
        data: {
          avgTeachingQuality: count > 0 ? Number(rawT.toFixed(1)) : 0,
          avgGradingFairness: count > 0 ? Number(rawG.toFixed(1)) : 0,
          avgHelpfulness: count > 0 ? Number(rawH.toFixed(1)) : 0,
          overallRating: count > 0 ? Number(((rawT + rawG + rawH) / 3).toFixed(1)) : 0,
          totalReviews: count,
        },
      });
    });

    if (normalizedCourseCode) {
      try {
        await recordMappingWithDedupe(`u:${authRes.user.id}`, normalizedCourseCode, facultyId);
      } catch (mapErr) {
        console.warn("Non-fatal mapping error after faculty review:", mapErr);
      }
    }

    updateTag(CACHE_TAGS.faculty);
    updateTag(CACHE_TAGS.courseFaculty);
    revalidatePath("/dashboard/faculty");
    revalidatePath("/tools/course-catalog");
    return { success: true };
  } catch (err: unknown) {
    console.error("Review submission error:", err);
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      return { error: "You have already reviewed this faculty member." };
    }
    return { error: "Failed to submit review" };
  }
}

export async function flagFacultyReview(reviewId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };
    if (!cuidSchema.safeParse(reviewId).success) return { error: "Invalid review ID" };

    const rateLimit = await checkPersistentRateLimit(`faculty-flag:${authRes.user.id}`, {
      maxRequests: 10,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Report limit reached. Try again later." };

    const review = await prisma.facultyReview.findFirst({
      where: { id: reviewId, isApproved: true },
      select: { id: true },
    });
    if (!review) return { error: "Review not found" };

    await prisma.$transaction(async (tx) => {
      await tx.reviewFlag.create({
        data: {
          reviewId,
          userId: authRes.user.id,
        },
      });
      await tx.facultyReview.update({
        where: { id: reviewId },
        data: { isFlagged: true },
      });
    });

    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      return { error: "You have already reported this review." };
    }
    return { error: "Failed to report review" };
  }
}

export async function getFacultyReviews(facultyId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const parsedId = cuidSchema.safeParse(facultyId);
    if (!parsedId.success) return { error: "Invalid faculty ID" };

    const ui = await safeGetLiveUiConfig();
    const allowAnonymous = ui.modules.faculty.allowAnonymousReviews;

    if (allowAnonymous) {
      const reviews = await prisma.facultyReview.findMany({
        where: { facultyId: parsedId.data, isApproved: true },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          courseCode: true,
          teachingQuality: true,
          gradingFairness: true,
          helpfulness: true,
          reviewText: true,
          createdAt: true,
          flags: {
            where: { userId: authRes.user.id },
            select: { id: true },
          },
        },
      });

      return {
        data: reviews.map((r) => ({
          id: r.id,
          courseCode: r.courseCode,
          teachingQuality: r.teachingQuality,
          gradingFairness: r.gradingFairness,
          helpfulness: r.helpfulness,
          reviewText: r.reviewText,
          isFlagged: r.flags.length > 0,
          authorName: null as string | null,
          authorMeta: null as string | null,
          createdAt: formatDhakaDate(r.createdAt),
        })),
      };
    }

    const reviews = await prisma.facultyReview.findMany({
      where: { facultyId: parsedId.data, isApproved: true },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        courseCode: true,
        teachingQuality: true,
        gradingFairness: true,
        helpfulness: true,
        reviewText: true,
        createdAt: true,
        flags: {
          where: { userId: authRes.user.id },
          select: { id: true },
        },
        user: {
          select: {
            name: true,
            batch: true,
            department: { select: { code: true } },
          },
        },
      },
    });

    return {
      data: reviews.map((r) => {
        const metaParts = [
          r.user?.department?.code || null,
          r.user?.batch ? `Batch ${r.user.batch}` : null,
        ].filter(Boolean);
        return {
          id: r.id,
          courseCode: r.courseCode,
          teachingQuality: r.teachingQuality,
          gradingFairness: r.gradingFairness,
          helpfulness: r.helpfulness,
          reviewText: r.reviewText,
          isFlagged: r.flags.length > 0,
          authorName: r.user?.name || "SEU Student",
          authorMeta: metaParts.length > 0 ? metaParts.join(" · ") : null,
          createdAt: formatDhakaDate(r.createdAt),
        };
      }),
    };
  } catch (err: unknown) {
    console.error("Failed to fetch reviews:", err);
    return { error: "Failed to fetch reviews" };
  }
}
