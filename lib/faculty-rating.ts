import "server-only";

import type { Prisma } from "@prisma/client";

/**
 * Authoritatively recomputes denormalized Faculty rating aggregates inside a transaction,
 * locking the Faculty row FOR UPDATE to prevent concurrent drift.
 */
export async function recalculateFacultyRating(
  tx: Prisma.TransactionClient,
  facultyId: string
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${facultyId} FOR UPDATE`;

  const agg = await tx.facultyReview.aggregate({
    where: { facultyId, isApproved: true },
    _count: { id: true },
    _avg: {
      teachingQuality: true,
      gradingFairness: true,
      helpfulness: true,
    },
  });

  const totalReviews = agg._count.id;
  const rawT = agg._avg.teachingQuality ?? 0;
  const rawG = agg._avg.gradingFairness ?? 0;
  const rawH = agg._avg.helpfulness ?? 0;
  const avgTeaching = totalReviews > 0 ? Number(rawT.toFixed(2)) : 0;
  const avgGrading = totalReviews > 0 ? Number(rawG.toFixed(2)) : 0;
  const avgHelpful = totalReviews > 0 ? Number(rawH.toFixed(2)) : 0;
  const overall =
    totalReviews > 0
      ? Number(((rawT + rawG + rawH) / 3).toFixed(2))
      : 0;

  await tx.faculty.update({
    where: { id: facultyId },
    data: {
      avgTeachingQuality: avgTeaching,
      avgGradingFairness: avgGrading,
      avgHelpfulness: avgHelpful,
      overallRating: overall,
      totalReviews,
    },
  });
}
