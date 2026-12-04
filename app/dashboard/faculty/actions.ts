"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

export async function getFacultyList() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const faculty = await prisma.faculty.findMany({
      include: {
        departments: {
          select: { code: true },
        },
      },
      orderBy: [{ overallRating: "desc" }, { name: "asc" }],
    });

    return {
      data: faculty.map((f) => ({
        id: f.id,
        name: f.name,
        designation: f.designation || "Faculty Member",
        initials: f.initials,
        department: f.departments.map((d) => d.code).join(", ") || "General",
        photoUrl: f.photoUrl,
        avgTeachingQuality: f.avgTeachingQuality,
        avgGradingFairness: f.avgGradingFairness,
        avgHelpfulness: f.avgHelpfulness,
        overallRating: f.overallRating,
        totalReviews: f.totalReviews,
      })),
    };
  } catch (err: unknown) {
    console.error("Failed to fetch faculty:", err);
    return { error: "Failed to fetch faculty" };
  }
}

const reviewSchema = z.object({
  facultyId: z.string().min(1),
  teachingQuality: z.number().int().min(1).max(5),
  gradingFairness: z.number().int().min(1).max(5),
  helpfulness: z.number().int().min(1).max(5),
  reviewText: z.string().trim().min(20, "Review must be at least 20 characters").max(2000),
});

export async function submitReview(data: z.infer<typeof reviewSchema>) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const parsed = reviewSchema.safeParse(data);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid input" };
    }

    const { facultyId, teachingQuality, gradingFairness, helpfulness, reviewText } = parsed.data;
    if (!z.string().cuid().safeParse(facultyId).success) return { error: "Invalid faculty ID" };
    const rateLimit = await checkPersistentRateLimit(`faculty-review:${session.user.id}`, { maxRequests: 5, windowSeconds: 60 * 60 });
    if (!rateLimit.success) return { error: "Review limit reached. Try again later." };

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${facultyId} FOR UPDATE`;
      await tx.facultyReview.create({
        data: {
          facultyId,
          userId: session.user.id,
          teachingQuality,
          gradingFairness,
          helpfulness,
          reviewText,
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

    revalidatePath("/dashboard/faculty");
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
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
    if (!z.string().cuid().safeParse(reviewId).success) return { error: "Invalid review ID" };
    const rateLimit = await checkPersistentRateLimit(`faculty-flag:${session.user.id}`, { maxRequests: 10, windowSeconds: 60 * 60 });
    if (!rateLimit.success) return { error: "Report limit reached. Try again later." };

    await prisma.facultyReview.update({
      where: { id: reviewId },
      data: { isFlagged: true },
    });

    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch {
    return { error: "Failed to report review" };
  }
}

export async function getFacultyReviews(facultyId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const reviews = await prisma.facultyReview.findMany({
      where: { facultyId, isApproved: true },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        teachingQuality: true,
        gradingFairness: true,
        helpfulness: true,
        reviewText: true,
        isFlagged: true,
        createdAt: true,
      },
    });

    return { data: reviews };
  } catch (err: unknown) {
    console.error("Failed to fetch reviews:", err);
    return { error: "Failed to fetch reviews" };
  }
}
