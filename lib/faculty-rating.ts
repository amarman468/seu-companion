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
  const avgTeaching = Number((agg._avg.teachingQuality ?? 0).toFixed(2));
  const avgGrading = Number((agg._avg.gradingFairness ?? 0).toFixed(2));
  const avgHelpful = Number((agg._avg.helpfulness ?? 0).toFixed(2));
  const overall =
    totalReviews > 0
      ? Number(((avgTeaching + avgGrading + avgHelpful) / 3).toFixed(2))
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
