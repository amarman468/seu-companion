"use server";

import bcrypt from "bcryptjs";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { deleteStoredFile } from "@/lib/storage";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { formatDhakaDate, formatDhakaTime, getDhakaIsoDate } from "@/lib/timezone";
import { recalculateFacultyRating } from "@/lib/faculty-rating";
import { extractSeuStudentId } from "@/lib/seu-identity";
import { isGoogleOAuthConfigured } from "@/auth";

const cuidSchema = z.string().cuid();

function safeRevalidateTag(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore outside request context
  }
}

// ─── Full User Detail, Edit, Password Reset & Hard Delete ───────────────────

export async function getAdminUserDetail(userId: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(userId).success) return { success: false, error: "Invalid user ID" };

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        studentId: true,
        batch: true,
        role: true,
        isBanned: true,
        membershipStatus: true,
        membershipExpiresAt: true,
        departmentId: true,
        department: { select: { id: true, code: true, name: true } },
        createdAt: true,
        membershipPayments: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            method: true,
            trxId: true,
            amountBdt: true,
            planCode: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            posts: true,
            comments: true,
            facultyReviews: true,
            questionPapers: true,
            marketplaceItems: true,
            toLetListings: true,
            chatMessages: true,
            classSchedules: true,
            assignments: true,
            examSchedules: true,
          },
        },
      },
    });

    if (!user) return { success: false, error: "User not found" };

    return {
      success: true,
      data: {
        ...user,
        membershipExpiresIso: user.membershipExpiresAt
          ? getDhakaIsoDate(user.membershipExpiresAt)
          : "",
        createdAtLabel: formatDhakaDate(user.createdAt),
        membershipPayments: user.membershipPayments.map((p) => ({
          ...p,
          createdAt: formatDhakaDate(p.createdAt),
        })),
      },
    };
  } catch (err) {
    console.error("Failed to fetch user detail:", err);
    return { success: false, error: "Failed to load user details." };
  }
}

const updateAdminUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  studentId: z.string().trim().max(40).nullable().optional(),
  batch: z.string().trim().max(20).nullable().optional(),
  departmentId: z.string().cuid().nullable().optional(),
  membershipStatus: z.enum(["UNPAID", "PENDING", "ACTIVE", "EXPIRED"]).optional(),
  membershipExpiresIso: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Use YYYY-MM-DD or leave blank for Lifetime")
    .optional(),
});

export async function updateAdminUser(userId: string, raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(userId).success) return { success: false, error: "Invalid user ID" };

  const parsed = updateAdminUserSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid user fields" };
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, studentId: true },
    });
    if (!existing) return { success: false, error: "User not found" };
    if (existing.role === "ADMIN" && existing.id !== authCheck.user.id) {
      return { success: false, error: "Cannot modify another administrator's account." };
    }

    const d = parsed.data;
    if (existing.role === "STUDENT") {
      const expectedStudentId = extractSeuStudentId(existing.email);
      const requestedStudentId = d.studentId?.trim() || null;
      const isAllowedStudentId =
        requestedStudentId === null ||
        requestedStudentId === existing.studentId ||
        (expectedStudentId !== null && requestedStudentId === expectedStudentId);
      if (!isAllowedStudentId) {
        return {
          success: false,
          error: expectedStudentId
            ? `Student ID must match the verified SEU email (${expectedStudentId}) or be left blank.`
            : "Cannot assign a custom Student ID to a student account without a verified id@seu.edu.bd email.",
        };
      }
    }
    let expiresDate: Date | null = null;
    if (d.membershipExpiresIso && d.membershipExpiresIso.length === 10) {
      const [yStr, mStr, dayStr] = d.membershipExpiresIso.split("-");
      const y = Number(yStr);
      const m = Number(mStr);
      const day = Number(dayStr);
      const probe = new Date(Date.UTC(y, m - 1, day));
      if (
        probe.getUTCFullYear() !== y ||
        probe.getUTCMonth() !== m - 1 ||
        probe.getUTCDate() !== day
      ) {
        return { success: false, error: "Invalid calendar date for membership expiry." };
      }
      expiresDate = new Date(`${d.membershipExpiresIso}T23:59:59+06:00`);
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        name: d.name,
        studentId: d.studentId?.trim() || null,
        batch: d.batch?.trim() || null,
        departmentId: d.departmentId || null,
        ...(d.membershipStatus ? { membershipStatus: d.membershipStatus } : {}),
        ...(d.membershipExpiresIso !== undefined ? { membershipExpiresAt: expiresDate } : {}),
      },
    });

    revalidatePath("/dashboard/admin");
    revalidatePath("/activate");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "user.profile.update",
      targetType: "User",
      targetId: userId,
      summary: `Updated user ${existing.email} (${d.name})`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to update user:", err);
    return { success: false, error: "Could not update user (check duplicate Student ID)." };
  }
}

export async function adminResetUserPassword(userId: string, newPassword: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(userId).success) return { success: false, error: "Invalid user ID" };
  if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
    return { success: false, error: "New password must be 8–128 characters." };
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    });
    if (!existing) return { success: false, error: "User not found" };
    if (existing.role === "ADMIN") {
      return { success: false, error: "Cannot reset another administrator's password from this panel." };
    }
    if (existing.role === "STUDENT") {
      return {
        success: false,
        error: "Student accounts sign in via verified SEU Google Workspace (id@seu.edu.bd) and do not use passwords.",
      };
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
      },
    });

    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "user.password.reset",
      targetType: "User",
      targetId: userId,
      summary: `Reset password and revoked active sessions for ${existing.email}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to reset password:", err);
    return { success: false, error: "Failed to reset password." };
  }
}

export async function deleteAdminUser(userId: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(userId).success) return { success: false, error: "Invalid user ID" };

  if (userId === authCheck.user.id) {
    return { success: false, error: "You cannot delete your own admin account." };
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        image: true,
        busSessions: { select: { validationPhotoUrl: true } },
        questionPapers: { select: { files: { select: { storageKey: true } } } },
        toLetListings: { select: { photos: { select: { storageKey: true } } } },
      },
    });
    if (!target) return { success: false, error: "User not found" };

    if (target.role === "ADMIN") {
      return { success: false, error: "Cannot delete another ADMIN account." };
    }

    const keysToClean: string[] = [];
    if (target.image?.startsWith("private:")) {
      keysToClean.push(target.image.slice("private:".length));
    } else if (target.image?.startsWith("/uploads/")) {
      keysToClean.push(target.image.replace(/^\/uploads\//, ""));
    }
    for (const s of target.busSessions) {
      if (s.validationPhotoUrl) keysToClean.push(s.validationPhotoUrl);
    }
    for (const qp of target.questionPapers) {
      for (const f of qp.files) {
        if (f.storageKey) keysToClean.push(f.storageKey);
      }
    }
    for (const tl of target.toLetListings ?? []) {
      for (const p of tl.photos ?? []) {
        if (p.storageKey) keysToClean.push(p.storageKey);
      }
    }

    if (typeof prisma.$transaction === "function") {
      await prisma.$transaction(async (tx) => {
        const [reviewedFaculties, votedPosts, likedMessages] = await Promise.all([
          tx.facultyReview.findMany({
            where: { userId },
            select: { facultyId: true },
            distinct: ["facultyId"],
          }),
          tx.postVote.findMany({
            where: { userId },
            select: { postId: true },
            distinct: ["postId"],
          }),
          tx.campusChatLike.findMany({
            where: { userId },
            select: { messageId: true },
            distinct: ["messageId"],
          }),
        ]);

        await tx.user.delete({ where: { id: userId } });

        for (const { facultyId } of reviewedFaculties) {
          await recalculateFacultyRating(tx, facultyId);
        }

        for (const { postId } of votedPosts) {
          const [upvotes, downvotes] = await Promise.all([
            tx.postVote.count({ where: { postId, type: "UP" } }),
            tx.postVote.count({ where: { postId, type: "DOWN" } }),
          ]);
          await tx.post.updateMany({ where: { id: postId }, data: { upvotes, downvotes } });
        }

        for (const { messageId } of likedMessages) {
          const likes = await tx.campusChatLike.count({ where: { messageId } });
          await tx.campusChatMessage.updateMany({ where: { id: messageId }, data: { likes } });
        }
      });
    } else {
      await prisma.user.delete({ where: { id: userId } });
    }

    if (keysToClean.length > 0) {
      await Promise.allSettled(keysToClean.map((key) => deleteStoredFile(key)));
    }

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/faculty");
    revalidatePath("/dashboard/forum");
    revalidatePath("/dashboard/chat");
    revalidatePath("/dashboard/to-let");
    revalidatePath("/dashboard/mart");
    revalidatePath("/dashboard/question-bank");
    revalidatePath("/dashboard/resources");
    revalidatePath("/dashboard/bus");
    revalidatePath("/tools/blood-donors");
    revalidatePath("/tools/cp-leaderboard");
    safeRevalidateTag(CACHE_TAGS.bloodDonors);
    safeRevalidateTag(CACHE_TAGS.cpLeaderboard);
    safeRevalidateTag(CACHE_TAGS.faculty);
    safeRevalidateTag(CACHE_TAGS.questionBank);
    safeRevalidateTag(CACHE_TAGS.campusMart);
    safeRevalidateTag(CACHE_TAGS.toLet);

    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "user.delete",
      targetType: "User",
      targetId: userId,
      summary: `Hard-deleted user ${target.email} (cleaned ${keysToClean.length} stored files)`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to delete user:", err);
    return { success: false, error: "Failed to delete user account." };
  }
}

// ─── Access Codes & Bulk Pass Extension ─────────────────────────────────────

export async function deleteAccessCode(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid access code ID" };

  try {
    const deleted = await prisma.accessCode.delete({ where: { id } });
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "access_code.delete",
      targetType: "AccessCode",
      targetId: id,
      summary: `Deleted access code ${deleted.code}`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete access code." };
  }
}

export async function bulkExtendActiveSemesterPasses(extraDays: number) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const days = Math.floor(extraDays);
  if (!Number.isFinite(days) || days < 1 || days > 180) {
    return { success: false, error: "Extension must be between 1 and 180 days." };
  }

  try {
    const affectedCount = await prisma.$executeRaw`
      UPDATE "User"
      SET "membershipExpiresAt" = "membershipExpiresAt" + (${days} * INTERVAL '1 day')
      WHERE "role" = 'STUDENT'
        AND "membershipStatus" = 'ACTIVE'
        AND "membershipExpiresAt" > NOW()
    `;
    const count = Number(affectedCount) || 0;

    revalidatePath("/dashboard/admin");
    revalidatePath("/activate");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "membership.bulk_extend",
      targetType: "User",
      summary: `Extended ${count} active Semester passes by +${days} days`,
    });
    return { success: true, count };
  } catch (err) {
    console.error("Failed to bulk extend semester passes:", err);
    return { success: false, error: "Failed to extend semester passes." };
  }
}

// ─── Announcements Edit & Delete ────────────────────────────────────────────

const updateAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(5).max(5000),
  type: z.enum(["GENERAL", "EVENT", "URGENT"]),
  eventDate: z.string().trim().max(40).optional(),
});

export async function getAdminAnnouncementsDetailed() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const rows = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    return {
      success: true,
      data: rows.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        type: a.type as "GENERAL" | "EVENT" | "URGENT",
        eventDateIso: a.eventDate ? getDhakaIsoDate(a.eventDate) : "",
        date: formatDhakaDate(a.createdAt),
      })),
    };
  } catch {
    return { success: false, error: "Failed to load announcements." };
  }
}

export async function updateAnnouncement(id: string, raw: unknown) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid announcement ID" };

  const parsed = updateAnnouncementSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid announcement" };
  }

  const rawDate = parsed.data.eventDate?.trim();
  const eventDate = rawDate
    ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T09:00:00+06:00` : rawDate)
    : null;
  if (eventDate && Number.isNaN(eventDate.getTime())) {
    return { success: false, error: "Invalid event date" };
  }

  try {
    await prisma.announcement.update({
      where: { id },
      data: {
        title: parsed.data.title,
        content: parsed.data.content,
        type: parsed.data.type,
        eventDate,
      },
    });
    safeRevalidateTag(CACHE_TAGS.events);
    revalidatePath("/dashboard/events");
    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "announcement.update",
      targetType: "Announcement",
      targetId: id,
      summary: `Updated announcement "${parsed.data.title}"`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to update announcement." };
  }
}

export async function deleteAnnouncement(id: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };
  if (!cuidSchema.safeParse(id).success) return { success: false, error: "Invalid announcement ID" };

  try {
    const existing = await prisma.announcement.findUnique({ where: { id }, select: { title: true } });
    if (!existing) return { success: false, error: "Announcement not found" };
    await prisma.announcement.delete({ where: { id } });
    safeRevalidateTag(CACHE_TAGS.events);
    revalidatePath("/dashboard/events");
    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "announcement.delete",
      targetType: "Announcement",
      targetId: id,
      summary: `Deleted announcement "${existing.title}"`,
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to delete announcement." };
  }
}

// ─── System Operations, Health, Rate Limits & Audit Log ─────────────────────

export async function getAdminSystemHealth() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    const started = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - started;

    const now = new Date();
    const [
      usersCount,
      coursesCount,
      facultyCount,
      postsCount,
      reviewsCount,
      qPapersCount,
      martCount,
      chatCount,
      snippetsCount,
      donorsCount,
      cpCount,
      blobFilesCount,
      legacyByteaAgg,
      activeRateLimits,
      expiredRateLimits,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.course.count(),
      prisma.faculty.count(),
      prisma.post.count(),
      prisma.facultyReview.count(),
      prisma.questionPaper.count(),
      prisma.marketplaceItem.count(),
      prisma.campusChatMessage.count({ where: { isDeleted: false } }),
      prisma.codeSnippet.count({ where: { expiresAt: { gt: now } } }),
      prisma.bloodDonor.count(),
      prisma.cpProfile.count(),
      prisma.questionPaperFile.count({ where: { storageKey: { not: null } } }),
      prisma.questionPaperFile.aggregate({
        where: { storageKey: null, data: { not: null } },
        _count: { _all: true },
        _sum: { sizeBytes: true },
      }),
      prisma.rateLimitBucket.count({ where: { resetAt: { gt: now } } }),
      prisma.rateLimitBucket.count({ where: { resetAt: { lte: now } } }),
    ]);

    return {
      success: true,
      data: {
        dbLatencyMs,
        counts: {
          users: usersCount,
          courses: coursesCount,
          faculty: facultyCount,
          posts: postsCount,
          reviews: reviewsCount,
          questionPapers: qPapersCount,
          martItems: martCount,
          chatMessages: chatCount,
          activeSnippets: snippetsCount,
          bloodDonors: donorsCount,
          cpProfiles: cpCount,
        },
        storage: {
          blobFilesCount,
          legacyByteaCount: legacyByteaAgg._count._all,
          legacyByteaMb: Number(((legacyByteaAgg._sum.sizeBytes ?? 0) / (1024 * 1024)).toFixed(2)),
        },
        rateLimits: {
          active: activeRateLimits,
          expired: expiredRateLimits,
        },
        integrations: {
          database: Boolean(process.env.DATABASE_URL),
          geminiAi: Boolean(process.env.GEMINI_API_KEY),
          openAiFallback: Boolean(process.env.OPENAI_API_KEY),
          nvidiaNim: Boolean(process.env.NVIDIA_API_KEY),
          openRouter: Boolean(process.env.OPENROUTER_API_KEY),
          vercelBlob: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
          googleOAuth: isGoogleOAuthConfigured,
          cronSecret: Boolean(process.env.CRON_SECRET),
          driverSecret: Boolean(process.env.DRIVER_TOKEN_SECRET),
        },
      },
    };
  } catch (err) {
    console.error("Failed to fetch system health:", err);
    return { success: false, error: "Failed to load system health." };
  }
}

export async function getAdminAuditLogs(rawLimit = 60) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const take = Math.max(10, Math.min(200, Math.floor(rawLimit)));

  try {
    const logs = await prisma.adminAuditLog.findMany({
      include: { admin: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take,
    });
    return {
      success: true,
      data: logs.map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        summary: l.summary,
        adminName: l.admin?.name || l.admin?.email || "System",
        createdAt: `${formatDhakaDate(l.createdAt)} ${formatDhakaTime(l.createdAt)}`,
      })),
    };
  } catch (err) {
    console.error("Failed to load audit logs:", err);
    return { success: false, error: "Failed to load audit log." };
  }
}

export async function clearRateLimitBuckets(prefix?: string) {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  const cleanPrefix = prefix?.trim().slice(0, 100) || "";

  try {
    const res = cleanPrefix
      ? await prisma.rateLimitBucket.deleteMany({
          where: { key: { startsWith: cleanPrefix } },
        })
      : await prisma.rateLimitBucket.deleteMany({
          where: { resetAt: { lte: new Date() } },
        });

    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "ops.rate_limits.clear",
      targetType: "RateLimitBucket",
      targetId: cleanPrefix || "expired",
      summary: cleanPrefix
        ? `Cleared ${res.count} rate-limit buckets matching "${cleanPrefix}"`
        : `Purged ${res.count} expired rate-limit buckets`,
    });
    return { success: true, count: res.count };
  } catch {
    return { success: false, error: "Failed to clear rate limits." };
  }
}

export async function revalidateAllAppCaches() {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) return { success: false, error: authCheck.error };

  try {
    for (const tag of Object.values(CACHE_TAGS)) {
      safeRevalidateTag(tag);
    }
    revalidatePath("/", "layout");
    revalidatePath("/tools", "layout");
    revalidatePath("/dashboard", "layout");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "ops.cache.revalidate_all",
      targetType: "System",
      summary: "Revalidated all application cache tags and route layouts",
    });
    return { success: true };
  } catch {
    return { success: false, error: "Failed to revalidate caches." };
  }
}
