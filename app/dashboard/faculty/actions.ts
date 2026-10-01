"use server";

import prisma from "@/lib/prisma"

export async function getFacultyList() {
  try {
    const faculty = await prisma.faculty.findMany({
      include: {
        departments: true,
      },
      orderBy: { name: 'asc' }
    });

    return { 
      data: faculty.map(f => ({
        id: f.id,
        name: f.name,
        designation: f.designation || 'Faculty Member',
        initials: f.initials,
        department: f.departments.map(d => d.code).join(", "),
        photoUrl: f.photoUrl,
        avgTeachingQuality: f.avgTeachingQuality,
        avgGradingFairness: f.avgGradingFairness,
        avgHelpfulness: f.avgHelpfulness,
        overallRating: f.overallRating,
        totalReviews: f.totalReviews,
      }))
    };
  } catch (err: any) {
    console.error(err);
    return { error: "Failed to fetch faculty" };
  }
}

import { auth } from "@/auth";
import { z } from "zod";

const reviewSchema = z.object({
  facultyId: z.string(),
  teachingQuality: z.number().min(1).max(5),
  gradingFairness: z.number().min(1).max(5),
  helpfulness: z.number().min(1).max(5),
  reviewText: z.string().min(20, "Review must be at least 20 characters").max(2000),
});

export async function submitReview(data: z.infer<typeof reviewSchema>) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    const parsed = reviewSchema.safeParse(data);
    if (!parsed.success) return { error: "Invalid data" };

    const { facultyId, teachingQuality, gradingFairness, helpfulness, reviewText } = parsed.data;

    // Create the review
    await prisma.facultyReview.create({
      data: {
        facultyId,
        userId: session.user.id,
        teachingQuality,
        gradingFairness,
        helpfulness,
        reviewText,
      }
    });

    // Recalculate averages
    const allReviews = await prisma.facultyReview.findMany({
      where: { facultyId, isApproved: true }
    });

    const count = allReviews.length;
    const avgT = allReviews.reduce((sum, r) => sum + r.teachingQuality, 0) / count;
    const avgG = allReviews.reduce((sum, r) => sum + r.gradingFairness, 0) / count;
    const avgH = allReviews.reduce((sum, r) => sum + r.helpfulness, 0) / count;
    const overall = (avgT + avgG + avgH) / 3;

    await prisma.faculty.update({
      where: { id: facultyId },
      data: {
        avgTeachingQuality: avgT,
        avgGradingFairness: avgG,
        avgHelpfulness: avgH,
        overallRating: overall,
        totalReviews: count
      }
    });

    return { success: true };
  } catch (err: any) {
    console.error(err);
    // Prisma unique constraint violation (P2002) - already reviewed
    if (err.code === 'P2002') return { error: "You have already reviewed this faculty member." };
    return { error: "Failed to submit review" };
  }
}

export async function getFacultyReviews(facultyId: string) {
  try {
    const reviews = await prisma.facultyReview.findMany({
      where: { facultyId, isApproved: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        teachingQuality: true,
        gradingFairness: true,
        helpfulness: true,
        reviewText: true,
        createdAt: true,
      }
    });

    return { data: reviews };
  } catch (err: any) {
    console.error(err);
    return { error: "Failed to fetch reviews" };
  }
}
