"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { deleteStoredFile } from "@/lib/storage";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import { recalculateFacultyRating } from "@/lib/faculty-rating";

const cuidSchema = z.string().cuid();

export type AdminContentKind =
  | "posts"
  | "reviews"
  | "questions"
  | "mart"
  | "tolet"
  | "resources"
  | "chat"
  | "codeshare";

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
}

export async function getAdminCommunityContent(
  kind: AdminContentKind,
  rawSearch = ""
): Promise<{
  success: boolean;
  error?: string;
  total?: number;
  data?: Array<Record<string, unknown>>;
}> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const search = rawSearch.trim().slice(0, 120);

  try {
    if (kind === "posts") {
      const where = search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { content: { contains: search, mode: "insensitive" as const } },
              { user: { name: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.post.findMany({
          where,
          include: {
            user: { select: { name: true, email: true } },
            _count: { select: { comments: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        prisma.post.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((p) => ({
          id: p.id,
          title: p.title,
          content: p.content,
          author: p.isAnonymous ? `${p.user.name || "Student"} (Anon)` : p.user.name || "Student",
          tags: p.tags,
          upvotes: p.upvotes,
          views: p.views,
          commentsCount: p._count.comments,
          isApproved: p.isApproved,
          createdAt: formatDhakaDate(p.createdAt),
        })),
      };
    }

    if (kind === "reviews") {
      const where = search
        ? {
            OR: [
              { reviewText: { contains: search, mode: "insensitive" as const } },
              { courseCode: { contains: search, mode: "insensitive" as const } },
              { faculty: { name: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.facultyReview.findMany({
          where,
          include: {
            user: { select: { name: true } },
            faculty: { select: { name: true, initials: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        prisma.facultyReview.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((r) => ({
          id: r.id,
          facultyName: r.faculty.name,
          facultyInitials: r.faculty.initials,
          courseCode: r.courseCode,
          author: r.user.name || "Student",
          reviewText: r.reviewText,
          rating: Number(
            ((r.teachingQuality + r.gradingFairness + r.helpfulness) / 3).toFixed(1)
          ),
          isApproved: r.isApproved,
          isFlagged: r.isFlagged,
          createdAt: formatDhakaDate(r.createdAt),
        })),
      };
    }

    if (kind === "questions") {
      const where = search
        ? {
            OR: [
              { courseCode: { contains: search, mode: "insensitive" as const } },
              { title: { contains: search, mode: "insensitive" as const } },
              { semester: { contains: search, mode: "insensitive" as const } },
              { facultyName: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.questionPaper.findMany({
          where,
          include: {
            uploader: { select: { name: true } },
            _count: { select: { files: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        prisma.questionPaper.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((q) => ({
          id: q.id,
          courseCode: q.courseCode,
          title: q.title,
          examType: q.examType,
          semester: q.semester,
          facultyName: q.facultyName,
          uploader: q.uploader.name || "Student",
          filesCount: q._count.files,
          downloads: q.downloads,
          externalUrl: q.externalUrl,
          isApproved: q.isApproved,
          createdAt: formatDhakaDate(q.createdAt),
        })),
      };
    }

    if (kind === "mart") {
      const where = search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { description: { contains: search, mode: "insensitive" as const } },
              { shopName: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.marketplaceItem.findMany({
          where,
          include: { seller: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        prisma.marketplaceItem.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((m) => ({
          id: m.id,
          title: m.title,
          priceBdt: m.priceBdt,
          category: m.category,
          condition: m.condition,
          shopName: m.shopName,
          seller: m.seller.name || "Student",
          isSold: m.isSold,
          isApproved: m.isApproved,
          createdAt: formatDhakaDate(m.createdAt),
        })),
      };
    }

    if (kind === "tolet") {
      const where = search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { area: { contains: search, mode: "insensitive" as const } },
              { propertyType: { contains: search, mode: "insensitive" as const } },
              { description: { contains: search, mode: "insensitive" as const } },
              { poster: { name: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.toLetListing.findMany({
          where,
          include: {
            poster: { select: { name: true } },
            _count: { select: { photos: true, flags: true } },
          },
          orderBy: [{ isFlagged: "desc" }, { createdAt: "desc" }],
          take: 80,
        }),
        prisma.toLetListing.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((t) => ({
          id: t.id,
          title: t.title,
          listingMode: t.listingMode,
          propertyType: t.propertyType,
          genderPreference: t.genderPreference,
          area: t.area,
          rentBdt: t.rentBdt,
          poster: t.poster.name || "Student",
          photosCount: t._count.photos,
          flagsCount: t._count.flags,
          isBooked: t.isBooked,
          isApproved: t.isApproved,
          isFlagged: t.isFlagged,
          createdAt: formatDhakaDate(t.createdAt),
        })),
      };
    }

    if (kind === "resources") {
      const where = search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { courseCode: { contains: search, mode: "insensitive" as const } },
              { fileUrl: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.resource.findMany({
          where,
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        prisma.resource.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((r) => ({
          id: r.id,
          title: r.title,
          courseCode: r.courseCode || "General",
          fileType: r.fileType,
          fileUrl: r.fileUrl,
          author: r.user.name || "Student",
          downloadCount: r.downloadCount,
          isApproved: r.isApproved,
          createdAt: formatDhakaDate(r.createdAt),
        })),
      };
    }

    if (kind === "chat") {
      const where = search
        ? {
            OR: [
              { content: { contains: search, mode: "insensitive" as const } },
              { room: { contains: search, mode: "insensitive" as const } },
              { user: { name: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {};
      const [rows, total] = await Promise.all([
        prisma.campusChatMessage.findMany({
          where,
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.campusChatMessage.count({ where }),
      ]);
      return {
        success: true,
        total,
        data: rows.map((c) => ({
          id: c.id,
          room: c.room,
          content: c.content,
          author: c.user.name || "Student",
          likes: c.likes,
          isPinned: c.isPinned,
          isEdited: Boolean(c.editedAt),
          isDeleted: c.isDeleted,
          createdAt: `${formatDhakaDate(c.createdAt)} ${formatDhakaTime(c.createdAt)}`,
        })),
      };
    }

    // codeshare
    const where = search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" as const } },
            { slug: { contains: search, mode: "insensitive" as const } },
            { language: { contains: search, mode: "insensitive" as const } },
            { authorName: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};
    const now = new Date();
    const [rows, total] = await Promise.all([
      prisma.codeSnippet.findMany({
        where,
        select: {
          id: true,
          slug: true,
          title: true,
          language: true,
          authorName: true,
          views: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.codeSnippet.count({ where }),
    ]);
    return {
      success: true,
      total,
      data: rows.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        language: s.language,
        authorName: s.authorName || "Anonymous",
        views: s.views,
        isExpired: s.expiresAt < now,
        expiresAt: formatDhakaDate(s.expiresAt),
        createdAt: formatDhakaDate(s.createdAt),
      })),
    };
  } catch (err) {
    console.error(`Failed to load admin content (${kind}):`, err);
    return { success: false, error: `Failed to load ${kind}.` };
  }
}

export async function updateAdminPost(
  id: string,
  raw: { title?: string; isApproved?: boolean }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid post ID" };

  const parsed = z
    .object({
      title: z.string().trim().min(3).max(200).optional(),
      isApproved: z.boolean().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid post update" };

  try {
    await prisma.post.update({ where: { id }, data: parsed.data });
    revalidatePath("/dashboard/forum");
    revalidatePath(`/dashboard/forum/${id}`);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.post.update",
      targetType: "Post",
      targetId: id,
      summary: `Updated forum post ${id} (${JSON.stringify(parsed.data)})`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update post." };
  }
}

export async function deleteAdminPost(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid post ID" };

  try {
    await prisma.post.delete({ where: { id } });
    revalidatePath("/dashboard/forum");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.post.delete",
      targetType: "Post",
      targetId: id,
      summary: `Deleted forum post ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete post." };
  }
}

export async function updateAdminReview(
  id: string,
  raw: { isApproved?: boolean; isFlagged?: boolean }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid review ID" };

  const parsed = z
    .object({
      isApproved: z.boolean().optional(),
      isFlagged: z.boolean().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid review update" };

  try {
    const review = await prisma.facultyReview.findUnique({
      where: { id },
      select: { facultyId: true },
    });
    if (!review) return { success: false, error: "Review not found." };

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${review.facultyId} FOR UPDATE`;
      const current = await tx.facultyReview.findUnique({
        where: { id },
        select: { facultyId: true },
      });
      if (!current) throw new Error("REVIEW_NOT_FOUND");
      if (current.facultyId !== review.facultyId) {
        await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${current.facultyId} FOR UPDATE`;
      }

      await tx.facultyReview.update({
        where: { id },
        data: parsed.data,
      });
      if (parsed.data.isFlagged === false) {
        await tx.reviewFlag.deleteMany({ where: { reviewId: id } });
      }
      await recalculateFacultyRating(tx, current.facultyId);
    });
    safeRevalidateTag(CACHE_TAGS.faculty);
    revalidatePath("/dashboard/faculty");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.review.update",
      targetType: "FacultyReview",
      targetId: id,
      summary: `Updated faculty review ${id} (${JSON.stringify(parsed.data)})`,
    });
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "REVIEW_NOT_FOUND") {
      return { success: false, error: "Review not found." };
    }
    return { success: false, error: "Failed to update review." };
  }
}

export async function deleteAdminReview(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid review ID" };

  try {
    const review = await prisma.facultyReview.findUnique({
      where: { id },
      select: { facultyId: true },
    });
    if (!review) return { success: false, error: "Review not found." };

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${review.facultyId} FOR UPDATE`;
      const current = await tx.facultyReview.findUnique({
        where: { id },
        select: { facultyId: true },
      });
      if (!current) throw new Error("REVIEW_NOT_FOUND");
      if (current.facultyId !== review.facultyId) {
        await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${current.facultyId} FOR UPDATE`;
      }

      await tx.facultyReview.delete({
        where: { id },
      });
      await recalculateFacultyRating(tx, current.facultyId);
    });
    safeRevalidateTag(CACHE_TAGS.faculty);
    revalidatePath("/dashboard/faculty");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.review.delete",
      targetType: "FacultyReview",
      targetId: id,
      summary: `Deleted faculty review ${id}`,
    });
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "REVIEW_NOT_FOUND") {
      return { success: false, error: "Review not found." };
    }
    return { success: false, error: "Failed to delete review." };
  }
}

export async function updateAdminQuestionPaper(
  id: string,
  raw: { isApproved?: boolean; title?: string; courseCode?: string; semester?: string }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid paper ID" };

  const parsed = z
    .object({
      isApproved: z.boolean().optional(),
      title: z.string().trim().min(3).max(160).optional(),
      courseCode: z.string().trim().min(3).max(24).optional(),
      semester: z.string().trim().min(3).max(32).optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid question paper update" };

  try {
    await prisma.questionPaper.update({ where: { id }, data: parsed.data });
    safeRevalidateTag(CACHE_TAGS.questionBank);
    revalidatePath("/dashboard/question-bank");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.question_paper.update",
      targetType: "QuestionPaper",
      targetId: id,
      summary: `Updated question paper ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update question paper." };
  }
}

export async function deleteAdminQuestionPaper(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid paper ID" };

  try {
    const existing = await prisma.questionPaper.findUnique({
      where: { id },
      select: { title: true, files: { select: { storageKey: true } } },
    });
    if (!existing) return { success: false, error: "Question paper not found" };

    await prisma.questionPaper.delete({ where: { id } });
    const keys = existing.files
      .map((f) => f.storageKey)
      .filter((k): k is string => Boolean(k));
    if (keys.length > 0) {
      await Promise.allSettled(keys.map((k) => deleteStoredFile(k)));
    }
    safeRevalidateTag(CACHE_TAGS.questionBank);
    revalidatePath("/dashboard/question-bank");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.question_paper.delete",
      targetType: "QuestionPaper",
      targetId: id,
      summary: `Deleted question paper "${existing.title}" (${keys.length} blob(s) cleaned)`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete question paper." };
  }
}

export async function updateAdminMartItem(
  id: string,
  raw: { isApproved?: boolean; isSold?: boolean; priceBdt?: number }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid listing ID" };

  const parsed = z
    .object({
      isApproved: z.boolean().optional(),
      isSold: z.boolean().optional(),
      priceBdt: z.number().int().min(0).max(500_000).optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid listing update" };

  try {
    await prisma.marketplaceItem.update({ where: { id }, data: parsed.data });
    safeRevalidateTag(CACHE_TAGS.campusMart);
    revalidatePath("/dashboard/mart");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.mart.update",
      targetType: "MarketplaceItem",
      targetId: id,
      summary: `Updated Campus Mart listing ${id} (${JSON.stringify(parsed.data)})`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update listing." };
  }
}

export async function deleteAdminMartItem(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid listing ID" };

  try {
    await prisma.marketplaceItem.delete({ where: { id } });
    safeRevalidateTag(CACHE_TAGS.campusMart);
    revalidatePath("/dashboard/mart");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.mart.delete",
      targetType: "MarketplaceItem",
      targetId: id,
      summary: `Deleted Campus Mart listing ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete listing." };
  }
}

export async function updateAdminToLetListing(
  id: string,
  raw: { isApproved?: boolean; isBooked?: boolean; isFlagged?: boolean }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid listing ID" };

  const parsed = z
    .object({
      isApproved: z.boolean().optional(),
      isBooked: z.boolean().optional(),
      isFlagged: z.boolean().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid To-Let update" };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.toLetListing.update({ where: { id }, data: parsed.data });
      if (parsed.data.isFlagged === false) {
        await tx.toLetFlag.deleteMany({ where: { listingId: id } });
      }
    });
    safeRevalidateTag(CACHE_TAGS.toLet);
    revalidatePath("/dashboard/to-let");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.tolet.update",
      targetType: "ToLetListing",
      targetId: id,
      summary: `Updated Campus To-Let listing ${id} (${JSON.stringify(parsed.data)})`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update To-Let listing." };
  }
}

export async function deleteAdminToLetListing(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid listing ID" };

  try {
    const existing = await prisma.toLetListing.findUnique({
      where: { id },
      select: { id: true, title: true, photos: { select: { storageKey: true } } },
    });
    if (!existing) return { success: false, error: "Listing not found." };

    await prisma.toLetListing.delete({ where: { id } });
    const keys = existing.photos
      .map((p) => p.storageKey)
      .filter((k): k is string => Boolean(k));
    if (keys.length > 0) {
      await Promise.allSettled(keys.map((k) => deleteStoredFile(k)));
    }

    safeRevalidateTag(CACHE_TAGS.toLet);
    revalidatePath("/dashboard/to-let");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.tolet.delete",
      targetType: "ToLetListing",
      targetId: id,
      summary: `Deleted Campus To-Let listing "${existing.title}" (${keys.length} photo blob(s) cleaned)`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete To-Let listing." };
  }
}

export async function updateAdminResource(
  id: string,
  raw: { isApproved?: boolean; title?: string }
) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid resource ID" };

  const parsed = z
    .object({
      isApproved: z.boolean().optional(),
      title: z.string().trim().min(3).max(160).optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid resource update" };

  try {
    await prisma.resource.update({ where: { id }, data: parsed.data });
    revalidatePath("/dashboard/resources");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.resource.update",
      targetType: "Resource",
      targetId: id,
      summary: `Updated resource ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update resource." };
  }
}

export async function deleteAdminResource(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid resource ID" };

  try {
    await prisma.resource.delete({ where: { id } });
    revalidatePath("/dashboard/resources");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.resource.delete",
      targetType: "Resource",
      targetId: id,
      summary: `Deleted resource ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete resource." };
  }
}

export async function toggleDeleteChatMessage(id: string, isDeleted: boolean) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid message ID" };

  try {
    await prisma.campusChatMessage.update({
      where: { id },
      data: { isDeleted, ...(isDeleted ? { isPinned: false } : {}) },
    });
    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: isDeleted ? "content.chat.hide" : "content.chat.restore",
      targetType: "CampusChatMessage",
      targetId: id,
      summary: `${isDeleted ? "Hid" : "Restored"} UniChat message ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update UniChat message." };
  }
}

export async function togglePinAdminChatMessage(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid message ID" };

  try {
    const existing = await prisma.campusChatMessage.findUnique({
      where: { id },
      select: { id: true, room: true, isPinned: true, isDeleted: true },
    });
    if (!existing || existing.isDeleted) {
      return { success: false, error: "Message not found or deleted" };
    }
    const nextPinned = !existing.isPinned;
    await prisma.$transaction(async (tx) => {
      if (nextPinned) {
        await tx.campusChatMessage.updateMany({
          where: { room: existing.room, isPinned: true },
          data: { isPinned: false },
        });
      }
      await tx.campusChatMessage.update({
        where: { id: existing.id },
        data: { isPinned: nextPinned },
      });
    });
    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: nextPinned ? "content.chat.pin" : "content.chat.unpin",
      targetType: "CampusChatMessage",
      targetId: id,
      summary: `${nextPinned ? "Pinned" : "Unpinned"} UniChat message in #${existing.room}`,
    });
    return { success: true, isPinned: nextPinned };
  } catch {
    return { success: false, error: "Failed to update pin." };
  }
}

export async function editAdminChatMessage(id: string, rawContent: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid message ID" };

  const content = rawContent.trim();
  if (!content || content.length > 2000) {
    return { success: false, error: "Content must be 1–2000 characters." };
  }

  try {
    await prisma.campusChatMessage.update({
      where: { id },
      data: { content, editedAt: new Date() },
    });
    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.chat.edit",
      targetType: "CampusChatMessage",
      targetId: id,
      summary: `Edited UniChat message ${id}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to edit UniChat message." };
  }
}

export async function purgeDeletedChatMessages() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const res = await prisma.campusChatMessage.deleteMany({ where: { isDeleted: true } });
    revalidatePath("/dashboard/chat");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.chat.purge",
      targetType: "CampusChatMessage",
      summary: `Purged ${res.count} soft-deleted UniChat messages`,
    });
    return { success: true, count: res.count };
  } catch {
    return { success: false, error: "Failed to purge deleted messages." };
  }
}

export async function deleteAdminCodeSnippet(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid snippet ID" };

  try {
    const deleted = await prisma.codeSnippet.delete({ where: { id } });
    revalidatePath("/tools/codeshare");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.codeshare.delete",
      targetType: "CodeSnippet",
      targetId: id,
      summary: `Deleted CodeShare snippet /${deleted.slug}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete snippet." };
  }
}

export async function purgeExpiredCodeSnippets() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const res = await prisma.codeSnippet.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "content.codeshare.purge",
      targetType: "CodeSnippet",
      summary: `Purged ${res.count} expired CodeShare snippets`,
    });
    return { success: true, count: res.count };
  } catch {
    return { success: false, error: "Failed to purge expired snippets." };
  }
}
