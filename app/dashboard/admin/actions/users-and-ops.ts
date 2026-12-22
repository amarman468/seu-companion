"use server";

import bcrypt from "bcryptjs";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { deleteStoredFile } from "@/lib/storage";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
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
          ? user.membershipExpiresAt.toISOString().slice(0, 10)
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
      select: { id: true, email: true, role: true },
    });
    if (!existing) return { success: false, error: "User not found" };

    const d = parsed.data;
    const expiresDate =
      d.membershipExpiresIso && d.membershipExpiresIso.length === 10
        ? new Date(`${d.membershipExpiresIso}T23:59:59+06:00`)
        : null;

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
    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!existing) return { success: false, error: "User not found" };

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "user.password.reset",
      targetType: "User",
      targetId: userId,
      summary: `Reset password for ${existing.email}`,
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
      },
    });
    if (!target) return { success: false, error: "User not found" };

    if (target.role === "ADMIN") {
      const otherAdmins = await prisma.user.count({
        where: { role: "ADMIN", isBanned: false, id: { not: userId } },
      });
      if (otherAdmins === 0) {
        return { success: false, error: "Cannot delete the last active ADMIN account." };
      }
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

    await prisma.user.delete({ where: { id: userId } });
    if (keysToClean.length > 0) {
      await Promise.allSettled(keysToClean.map((key) => deleteStoredFile(key)));
    }

    revalidatePath("/dashboard/admin");
    safeRevalidateTag(CACHE_TAGS.bloodDonors);
    safeRevalidateTag(CACHE_TAGS.cpLeaderboard);
    safeRevalidateTag(CACHE_TAGS.faculty);
    safeRevalidateTag(CACHE_TAGS.questionBank);
    safeRevalidateTag(CACHE_TAGS.campusMart);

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
    const now = new Date();
    const activeTermUsers = await prisma.user.findMany({
      where: {
        role: "STUDENT",
        membershipStatus: "ACTIVE",
        membershipExpiresAt: { gt: now },
      },
      select: { id: true, membershipExpiresAt: true },
    });

    const addMs = days * 24 * 60 * 60 * 1000;
    await prisma.$transaction(
      activeTermUsers.map((u) =>
        prisma.user.update({
          where: { id: u.id },
          data: { membershipExpiresAt: new Date(u.membershipExpiresAt!.getTime() + addMs) },
        })
      )
    );

    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.user.id,
      action: "membership.bulk_extend",
      targetType: "User",
      summary: `Extended ${activeTermUsers.length} active Semester passes by +${days} days`,
    });
    return { success: true, count: activeTermUsers.length };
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
        eventDateIso: a.eventDate ? a.eventDate.toISOString().slice(0, 10) : "",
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
