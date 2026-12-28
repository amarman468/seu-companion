"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { recordAdminAudit } from "@/lib/admin-audit";
import { getLiveBusRoutes, getLiveMembershipConfig } from "@/lib/site-config";
import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { deleteStoredFile } from "@/lib/storage";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";
import {
  computeNextExpiryDate,
  hasActiveMembership,
  normalizeAccessCode,
} from "@/lib/membership";
import { recalculateFacultyRating } from "@/lib/faculty-rating";
import { isSeuStudentEmail } from "@/lib/seu-identity";
import crypto from "node:crypto";

async function verifyAdmin() {
  const res = await requireAdmin();
  if (!res.ok) {
    return { authorized: false as const, error: res.error, session: null };
  }
  return { authorized: true as const, error: null, session: { user: res.user } };
}

async function terminateDriverSessions(driverId: string) {
  const activeSessions = await prisma.busSession.findMany({
    where: { driverId },
    select: { id: true, validationPhotoUrl: true },
  });
  if (activeSessions.length === 0) return;

  await prisma.busSession.deleteMany({
    where: { id: { in: activeSessions.map((s) => s.id) } },
  });

  await Promise.all(
    activeSessions
      .map((s) => s.validationPhotoUrl)
      .filter((url): url is string => Boolean(url))
      .map((url) => deleteStoredFile(url).catch(() => {}))
  );
}

const getUsersOptionsSchema = z
  .object({
    pageSize: z.number().int().min(10).max(200).optional(),
    search: z.string().trim().max(120).optional(),
    departmentCode: z.string().trim().max(20).optional(),
  })
  .optional();

export async function getAdminUsers(rawOptions?: {
  pageSize?: number;
  search?: string;
  departmentCode?: string;
}) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  const parsedOptions = getUsersOptionsSchema.safeParse(rawOptions);
  const pageSize = parsedOptions.success ? parsedOptions.data?.pageSize ?? 100 : 100;
  const search = parsedOptions.success ? parsedOptions.data?.search?.trim() || "" : "";
  const departmentCode = parsedOptions.success ? parsedOptions.data?.departmentCode?.trim() || "" : "";

  const where: {
    OR?: Array<Record<string, unknown>>;
    department?: { code: string };
  } = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { studentId: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }
  if (departmentCode && departmentCode !== "ALL") {
    where.department = { code: departmentCode };
  }

  try {
    const [users, totalMatched] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          studentId: true,
          name: true,
          department: { select: { code: true } },
          batch: true,
          role: true,
          isBanned: true,
          membershipStatus: true,
          membershipExpiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      success: true,
      currentAdminId: authCheck.session?.user?.id,
      totalMatched,
      data: users.map((u) => ({
        id: u.id,
        studentId: u.studentId || (u.role === "DRIVER" ? "DRIVER" : "N/A"),
        name: u.name || "Unknown",
        department: u.department?.code || (u.role === "DRIVER" ? "Transport" : "N/A"),
        batch: u.batch || "N/A",
        role: u.role,
        status: u.isBanned ? ("BANNED" as const) : ("ACTIVE" as const),
        membershipStatus: u.membershipStatus,
        hasActiveMembership: hasActiveMembership(
          u.role,
          u.membershipStatus,
          u.membershipExpiresAt
        ),
        membershipExpiresAt: u.membershipExpiresAt
          ? formatDhakaDate(u.membershipExpiresAt)
          : null,
        joinedDate: formatDhakaDate(u.createdAt),
      })),
    };
  } catch (error) {
    console.error("Failed to fetch users", error);
    return { success: false, error: "Failed to fetch users" };
  }
}

export async function getModerationQueue() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const [
      flaggedReviews,
      unapprovedPosts,
      unapprovedResources,
      unapprovedQuestions,
      unapprovedMartItems,
      flaggedOrPendingToLets,
    ] = await Promise.all([
      prisma.facultyReview.findMany({
        where: { OR: [{ isApproved: false }, { isFlagged: true }] },
        include: {
          user: { select: { id: true, name: true } },
          faculty: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.post.findMany({
        where: { isApproved: false },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.resource.findMany({
        where: { isApproved: false },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.questionPaper.findMany({
        where: { isApproved: false },
        include: { uploader: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.marketplaceItem.findMany({
        where: { isApproved: false },
        include: { seller: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.toLetListing.findMany({
        where: { OR: [{ isApproved: false }, { isFlagged: true }] },
        include: {
          poster: { select: { id: true, name: true } },
          flags: { orderBy: { createdAt: "desc" }, take: 1, select: { reason: true } },
          _count: { select: { flags: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const items = [
      ...flaggedReviews.map((r) => ({
        id: `review-${r.id}`,
        type: "review" as const,
        title: `Faculty Review: ${r.faculty.name}`,
        author: r.user.name || "Unknown",
        authorId: r.user.id,
        flagReason: r.isFlagged ? "Flagged by users" : "Pending approval",
        date: formatDhakaDate(r.createdAt),
        content: r.reviewText,
        status: "pending" as const,
      })),
      ...unapprovedPosts.map((p) => ({
        id: `post-${p.id}`,
        type: "post" as const,
        title: `Forum Post: ${p.title}`,
        author: p.isAnonymous ? "Anonymous" : p.user.name || "Unknown",
        authorId: p.user.id,
        flagReason: "Pending approval",
        date: formatDhakaDate(p.createdAt),
        content: p.content,
        status: "pending" as const,
      })),
      ...unapprovedResources.map((res) => ({
        id: `resource-${res.id}`,
        type: "resource" as const,
        title: `Resource: ${res.title} (${res.courseCode || "General"})`,
        author: res.user.name || "Unknown",
        authorId: res.user.id,
        flagReason: "Pending approval",
        date: formatDhakaDate(res.createdAt),
        content: `${res.description ? `${res.description} — ` : ""}${res.fileUrl}`,
        status: "pending" as const,
      })),
      ...unapprovedQuestions.map((qp) => ({
        id: `question-${qp.id}`,
        type: "question" as const,
        title: `Question Paper: ${qp.courseCode} ${qp.examType} (${qp.semester}) — ${qp.title}`,
        author: qp.uploader.name || "Unknown",
        authorId: qp.uploader.id,
        flagReason: "Pending approval",
        date: formatDhakaDate(qp.createdAt),
        content: `${qp.notes ? `${qp.notes} — ` : ""}${qp.externalUrl || "Uploaded exam paper"}`,
        status: "pending" as const,
      })),
      ...unapprovedMartItems.map((m) => ({
        id: `mart-${m.id}`,
        type: "mart" as const,
        title: `Campus Mart: ${m.title} (৳${m.priceBdt})`,
        author: m.seller.name || "Unknown",
        authorId: m.seller.id,
        flagReason: "Pending approval",
        date: formatDhakaDate(m.createdAt),
        content: `${m.category} · ${m.condition} — ${m.description}`,
        status: "pending" as const,
      })),
      ...flaggedOrPendingToLets.map((t) => ({
        id: `tolet-${t.id}`,
        type: "tolet" as const,
        title: `Campus To-Let (${t.area}): ${t.title} (৳${t.rentBdt}/mo)`,
        author: t.poster.name || "Unknown",
        authorId: t.poster.id,
        flagReason: t.isFlagged
          ? t.flags[0]?.reason
            ? `Flagged (${t._count.flags}): ${t.flags[0].reason}`
            : `Flagged by ${t._count.flags || 1} student(s)`
          : "Pending approval",
        date: formatDhakaDate(t.createdAt),
        content: `${t.listingMode} · ${t.propertyType} · ${t.genderPreference} — ${t.description}`,
        status: "pending" as const,
      })),
    ];

    return { success: true, data: items };
  } catch (error) {
    console.error("Failed to fetch moderation queue", error);
    return { success: false, error: "Failed to fetch moderation queue" };
  }
}

export async function getAdminStats() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const [
      totalUsers,
      activePosts,
      activeSessions,
      departmentsWithUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.post.count({ where: { isApproved: true } }),
      prisma.busSession.findMany({
        where: { isActive: true },
        include: {
          locations: { orderBy: { timestamp: "desc" }, take: 1 },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.department.findMany({
        select: {
          code: true,
          name: true,
          _count: { select: { users: true } },
        },
      }),
    ]);

    const liveRoutes = await getLiveBusRoutes();
    const routeMap = new Map(liveRoutes.map((r) => [r.id, r.name]));
    const totalDeptUsers = departmentsWithUsers.reduce((s, d) => s + d._count.users, 0);
    const departmentShares = departmentsWithUsers
      .map((d) => ({
        code: d.code,
        name: `${d.name} (${d.code})`,
        count: d._count.users,
        percent: totalDeptUsers > 0 ? Math.round((d._count.users / totalDeptUsers) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const staleCutoffMs = Date.now() - 30 * 60 * 1000;
    const liveSessions = activeSessions.filter((s) => {
      const latestActivity = s.locations[0]?.timestamp ?? s.createdAt;
      return latestActivity.getTime() >= staleCutoffMs;
    });

    const activeFleet = liveSessions.map((s) => ({
      sessionId: s.id,
      routeName: routeMap.get(s.routeId) || `Route ${s.routeId}`,
      startedAt: formatDhakaTime(s.createdAt),
      lastPing: s.locations[0]?.timestamp
        ? formatDhakaTime(s.locations[0].timestamp)
        : "Awaiting GPS",
    }));

    return {
      success: true,
      data: {
        totalUsers,
        activePosts,
        activeDrivers: liveSessions.length,
        departmentShares,
        activeFleet,
      },
    };
  } catch (error) {
    console.error("Failed to fetch stats:", error);
    return { success: false, error: "Failed to fetch stats" };
  }
}

export async function moderateItem(itemKey: string, action: "approved" | "rejected") {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  const inputResult = z
    .object({
      itemKey: z.string().trim().min(3).max(160),
      action: z.enum(["approved", "rejected"]),
    })
    .safeParse({ itemKey, action });
  if (!inputResult.success) {
    return { success: false, error: "Invalid moderation action" };
  }

  const dashIdx = inputResult.data.itemKey.indexOf("-");
  if (dashIdx <= 0 || dashIdx === inputResult.data.itemKey.length - 1) {
    return { success: false, error: "Invalid item ID format" };
  }
  const type = inputResult.data.itemKey.slice(0, dashIdx);
  const id = inputResult.data.itemKey.slice(dashIdx + 1);
  if (!z.string().cuid().safeParse(id).success) {
    return { success: false, error: "Invalid item ID format" };
  }

  try {
    if (type === "review") {
      await prisma.$transaction(async (tx) => {
        const review = await tx.facultyReview.findUnique({
          where: { id },
          select: { facultyId: true },
        });
        if (!review) throw new Error("Moderation item not found");

        // Lock the parent Faculty row so concurrent review submissions and moderations serialize cleanly.
        await tx.$queryRaw`SELECT "id" FROM "Faculty" WHERE "id" = ${review.facultyId} FOR UPDATE`;

        if (inputResult.data.action === "approved") {
          await tx.facultyReview.update({
            where: { id },
            data: { isApproved: true, isFlagged: false },
          });
          await tx.reviewFlag.deleteMany({ where: { reviewId: id } });
        } else {
          await tx.facultyReview.delete({ where: { id } });
        }

        await recalculateFacultyRating(tx, review.facultyId);
      });
    } else if (type === "post") {
      if (inputResult.data.action === "approved") {
        await prisma.post.update({
          where: { id },
          data: { isApproved: true },
        });
      } else {
        await prisma.post.delete({ where: { id } });
      }
    } else if (type === "resource") {
      if (inputResult.data.action === "approved") {
        await prisma.resource.update({
          where: { id },
          data: { isApproved: true },
        });
      } else {
        await prisma.resource.delete({ where: { id } });
      }
    } else if (type === "question") {
      if (inputResult.data.action === "approved") {
        await prisma.questionPaper.update({
          where: { id },
          data: { isApproved: true },
        });
      } else {
        const existing = await prisma.questionPaper.findUnique({
          where: { id },
          select: { files: { select: { storageKey: true } } },
        });
        await prisma.questionPaper.delete({ where: { id } });
        const keys = (existing?.files ?? [])
          .map((f) => f.storageKey)
          .filter((key): key is string => Boolean(key));
        if (keys.length > 0) {
          await Promise.allSettled(keys.map((key) => deleteStoredFile(key)));
        }
      }
    } else if (type === "mart") {
      if (inputResult.data.action === "approved") {
        await prisma.marketplaceItem.update({
          where: { id },
          data: { isApproved: true },
        });
      } else {
        await prisma.marketplaceItem.delete({ where: { id } });
      }
    } else if (type === "tolet") {
      if (inputResult.data.action === "approved") {
        await prisma.$transaction([
          prisma.toLetListing.update({
            where: { id },
            data: { isApproved: true, isFlagged: false },
          }),
          prisma.toLetFlag.deleteMany({ where: { listingId: id } }),
        ]);
      } else {
        const existing = await prisma.toLetListing.findUnique({
          where: { id },
          select: { photos: { select: { storageKey: true } } },
        });
        await prisma.toLetListing.delete({ where: { id } });
        const keys = (existing?.photos ?? [])
          .map((p) => p.storageKey)
          .filter((key): key is string => Boolean(key));
        if (keys.length > 0) {
          await Promise.allSettled(keys.map((key) => deleteStoredFile(key)));
        }
      }
    } else {
      return { success: false, error: "Unsupported moderation item type" };
    }

    if (type === "review") {
      updateTag(CACHE_TAGS.faculty);
    } else if (type === "question") {
      updateTag(CACHE_TAGS.questionBank);
    } else if (type === "mart") {
      updateTag(CACHE_TAGS.campusMart);
    } else if (type === "tolet") {
      updateTag(CACHE_TAGS.toLet);
    }
    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/faculty");
    revalidatePath("/dashboard/forum");
    revalidatePath("/dashboard/resources");
    revalidatePath("/dashboard/question-bank");
    revalidatePath("/dashboard/mart");
    revalidatePath("/dashboard/to-let");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: `moderation.${type}.${inputResult.data.action}`,
      targetType: type,
      targetId: id,
      summary: `Moderated ${type} (${id}): ${inputResult.data.action}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Moderation action failed:", err);
    return { success: false, error: "Failed to apply moderation action" };
  }
}

export async function toggleUserBan(userId: string, targetBanned: boolean) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const input = z
    .object({ userId: z.string().cuid(), targetBanned: z.boolean() })
    .safeParse({ userId, targetBanned });
  if (!input.success) return { success: false, error: "Invalid user status request" };

  if (input.data.userId === authCheck.session.user.id) {
    return { success: false, error: "You cannot suspend your own admin account" };
  }

  try {
    const updated = await prisma.user.updateMany({
      where: {
        id: input.data.userId,
        role: { not: "ADMIN" },
      },
      data: {
        isBanned: input.data.targetBanned,
        ...(input.data.targetBanned ? { sessionVersion: { increment: 1 } } : {}),
      },
    });

    if (updated.count === 0) {
      const existing = await prisma.user.findUnique({
        where: { id: input.data.userId },
        select: { role: true },
      });
      if (!existing) return { success: false, error: "User not found" };
      return { success: false, error: "Cannot suspend another administrator" };
    }

    if (input.data.targetBanned) {
      await terminateDriverSessions(input.data.userId);
    }

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/bus");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: input.data.targetBanned ? "user.ban" : "user.unban",
      targetType: "User",
      targetId: input.data.userId,
      summary: `${input.data.targetBanned ? "Suspended" : "Unbanned"} user ${input.data.userId}`,
    });
    return { success: true, isBanned: input.data.targetBanned };
  } catch (err) {
    console.error("Failed to toggle user ban:", err);
    return { success: false, error: "Failed to update user status" };
  }
}

export async function forceEndBusSession(sessionId: string) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  if (!z.string().cuid().safeParse(sessionId).success) {
    return { success: false, error: "Invalid session ID" };
  }

  try {
    const existing = await prisma.busSession.findUnique({
      where: { id: sessionId },
      select: { id: true, validationPhotoUrl: true },
    });
    if (!existing) {
      return { success: false, error: "Session not found" };
    }

    await prisma.busSession.delete({ where: { id: sessionId } });
    if (existing.validationPhotoUrl) {
      await deleteStoredFile(existing.validationPhotoUrl).catch(() => {});
    }

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/bus");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: "bus.session.force_end",
      targetType: "BusSession",
      targetId: sessionId,
      summary: `Force-ended live bus session ${sessionId}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to end bus session:", err);
    return { success: false, error: "Failed to terminate bus session" };
  }
}

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(5).max(5000),
  type: z.enum(["GENERAL", "EVENT", "URGENT"]),
  eventDate: z.string().trim().max(40).optional(),
});

function parseDhakaEventDate(raw?: string): Date | null {
  if (!raw) return null;
  // Local datetime input ("YYYY-MM-DDTHH:mm") is interpreted as Asia/Dhaka (+06:00)
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)
    ? `${raw}+06:00`
    : /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? `${raw}T09:00:00+06:00`
      : raw;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function createAnnouncement(
  title: string,
  content: string,
  type: "GENERAL" | "EVENT" | "URGENT",
  eventDate?: string
) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = announcementSchema.safeParse({ title, content, type, eventDate });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid announcement" };
  }

  let parsedEventDate: Date | null = null;
  if (parsed.data.eventDate) {
    parsedEventDate = parseDhakaEventDate(parsed.data.eventDate);
    if (!parsedEventDate) {
      return { success: false, error: "Invalid event date/time format" };
    }
  }

  try {
    const announcement = await prisma.announcement.create({
      data: {
        adminId: authCheck.session.user.id,
        title: parsed.data.title,
        content: parsed.data.content,
        type: parsed.data.type,
        eventDate: parsedEventDate,
      },
      select: {
        id: true,
        title: true,
        type: true,
        eventDate: true,
      },
    });

    updateTag(CACHE_TAGS.events);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/events");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: "announcement.create",
      targetType: "Announcement",
      targetId: announcement.id,
      summary: `Published ${announcement.type} announcement: ${announcement.title.slice(0, 120)}`,
    });
    return {
      success: true,
      data: {
        id: announcement.id,
        title: announcement.title,
        type: announcement.type,
        eventDate: announcement.eventDate ? formatDhakaDate(announcement.eventDate) : undefined,
      },
    };
  } catch (err) {
    console.error("Failed to create announcement:", err);
    return { success: false, error: "Failed to publish announcement" };
  }
}

const createDriverSchema = z.object({
  name: z.string().trim().min(2, "Driver name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Valid email address is required").max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export async function createDriverAccount(rawInput: {
  name: string;
  email: string;
  password: string;
}) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  const parsed = createDriverSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  try {
    const existing = await prisma.user.findFirst({
      where: { email: { equals: parsed.data.email, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      return { success: false, error: "An account with this email already exists" };
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const driver = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: "DRIVER",
        membershipStatus: "UNPAID",
      },
      select: {
        id: true,
        name: true,
        role: true,
        isBanned: true,
        membershipStatus: true,
        createdAt: true,
      },
    });

    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: "user.driver.create",
      targetType: "User",
      targetId: driver.id,
      summary: `Created DRIVER account ${parsed.data.email}`,
    });
    return {
      success: true,
      data: {
        id: driver.id,
        studentId: "DRIVER",
        name: driver.name || "Driver",
        department: "Transport",
        batch: "N/A",
        role: driver.role,
        status: driver.isBanned ? ("BANNED" as const) : ("ACTIVE" as const),
        membershipStatus: driver.membershipStatus,
        hasActiveMembership: true,
        membershipExpiresAt: null,
        joinedDate: formatDhakaDate(driver.createdAt),
      },
    };
  } catch (err: unknown) {
    console.error("Failed to create driver account:", err);
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return { success: false, error: "An account with this email already exists" };
    }
    return { success: false, error: "Failed to create driver account" };
  }
}

const roleChangeSchema = z.object({
  userId: z.string().cuid(),
  role: z.enum(["STUDENT", "DRIVER"]),
});

export async function setUserRole(userId: string, role: "STUDENT" | "DRIVER") {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = roleChangeSchema.safeParse({ userId, role });
  if (!parsed.success) {
    return { success: false, error: "Invalid user or role" };
  }

  if (parsed.data.userId === authCheck.session.user.id) {
    return { success: false, error: "You cannot change your own admin role" };
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { email: true, role: true },
    });
    if (!existing) return { success: false, error: "User not found" };
    if (existing.role === "ADMIN") {
      return { success: false, error: "Cannot change another administrator's role" };
    }
    if (parsed.data.role === "STUDENT" && !isSeuStudentEmail(existing.email)) {
      return {
        success: false,
        error:
          "Cannot assign STUDENT role: student accounts must use an official SEU student email (id@seu.edu.bd).",
      };
    }

    const updated = await prisma.user.updateMany({
      where: {
        id: parsed.data.userId,
        role: { not: "ADMIN" },
      },
      data: {
        role: parsed.data.role,
        ...(parsed.data.role === "STUDENT" ? { passwordHash: null } : {}),
        sessionVersion: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      return { success: false, error: "Cannot change another administrator's role" };
    }

    if (parsed.data.role !== "DRIVER") {
      await terminateDriverSessions(parsed.data.userId);
    }

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/bus");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: "user.role.update",
      targetType: "User",
      targetId: parsed.data.userId,
      summary: `Changed user ${parsed.data.userId} role to ${parsed.data.role}`,
    });
    return { success: true, role: parsed.data.role };
  } catch (err) {
    console.error("Failed to update user role:", err);
    return { success: false, error: "Failed to update user role" };
  }
}

export async function broadcastAdminBusAlert(routeName: string, message: string) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = z
    .object({
      routeName: z.string().trim().min(2).max(160),
      message: z.string().trim().min(5).max(500),
    })
    .safeParse({ routeName, message });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid bus alert" };
  }

  try {
    const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const [busUpdate, announcement] = await Promise.all([
      prisma.busUpdate.create({
        data: {
          userId: authCheck.session.user.id,
          routeName: parsed.data.routeName,
          location: "Admin Transit Alert",
          note: parsed.data.message,
          expiresAt,
        },
        select: { id: true },
      }),
      prisma.announcement.create({
        data: {
          adminId: authCheck.session.user.id,
          title: `Bus Alert: ${parsed.data.routeName}`,
          content: parsed.data.message,
          type: "URGENT",
        },
        select: { id: true },
      }),
    ]);

    updateTag(CACHE_TAGS.events);
    revalidatePath("/dashboard/bus");
    revalidatePath("/dashboard/events");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: "bus.alert.broadcast",
      targetType: "BusUpdate",
      targetId: busUpdate.id,
      summary: `Broadcasted transit alert for ${parsed.data.routeName}: ${parsed.data.message.slice(0, 120)}`,
      metadata: { announcementId: announcement.id },
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to broadcast bus alert:", err);
    return { success: false, error: "Failed to broadcast bus alert." };
  }
}

export async function getMembershipPayments() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const [payments, pendingCount, approvedAgg, activeStudentsCount, codes] = await Promise.all([
      prisma.membershipPayment.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 100,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              studentId: true,
              membershipStatus: true,
            },
          },
        },
      }),
      prisma.membershipPayment.count({
        where: { status: "PENDING" },
      }),
      prisma.membershipPayment.aggregate({
        where: { status: "APPROVED" },
        _sum: { amountBdt: true },
        _count: { _all: true },
      }),
      prisma.user.count({
        where: {
          role: "STUDENT",
          membershipStatus: "ACTIVE",
          OR: [{ membershipExpiresAt: null }, { membershipExpiresAt: { gt: new Date() } }],
        },
      }),
      prisma.accessCode.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return {
      success: true,
      data: {
        summary: {
          pendingCount,
          approvedRevenueBdt: approvedAgg._sum.amountBdt ?? 0,
          approvedPaymentsCount: approvedAgg._count._all,
          activeStudentsCount,
        },
        payments: payments.map((p) => ({
          id: p.id,
          userId: p.userId,
          userName: p.user.name || "Student",
          userEmail: p.user.email,
          studentId: p.user.studentId || "N/A",
          method: p.method,
          senderPhone: p.senderPhone,
          trxId: p.trxId,
          amountBdt: p.amountBdt,
          planCode: p.planCode,
          durationDays: p.durationDays,
          status: p.status,
          adminNote: p.adminNote,
          createdAt: formatDhakaDate(p.createdAt),
        })),
        accessCodes: codes.map((c) => ({
          id: c.id,
          code: c.code,
          planCode: c.planCode,
          durationDays: c.durationDays,
          maxUses: c.maxUses,
          usedCount: c.usedCount,
          isActive: c.isActive,
          note: c.note,
          expiresAt: c.expiresAt ? formatDhakaDate(c.expiresAt) : null,
          createdAt: formatDhakaDate(c.createdAt),
        })),
      },
    };
  } catch (err) {
    console.error("Failed to load membership payments:", err);
    return { success: false, error: "Failed to load payments" };
  }
}

export async function reviewMembershipPayment(
  paymentId: string,
  decision: "APPROVED" | "REJECTED",
  adminNote?: string
) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = z
    .object({
      paymentId: z.string().cuid(),
      decision: z.enum(["APPROVED", "REJECTED"]),
      adminNote: z.string().trim().max(300).optional(),
    })
    .safeParse({ paymentId, decision, adminNote });
  if (!parsed.success) {
    return { success: false, error: "Invalid payment review request" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "MembershipPayment" WHERE "id" = ${parsed.data.paymentId} FOR UPDATE
      `;
      const payment = await tx.membershipPayment.findUnique({
        where: { id: parsed.data.paymentId },
        select: {
          id: true,
          userId: true,
          status: true,
          durationDays: true,
        },
      });
      if (!payment) throw new Error("PAYMENT_NOT_FOUND");
      if (payment.status !== "PENDING") throw new Error("ALREADY_REVIEWED");

      await tx.$queryRaw`
        SELECT "id" FROM "User" WHERE "id" = ${payment.userId} FOR UPDATE
      `;
      const freshUser = await tx.user.findUnique({
        where: { id: payment.userId },
        select: {
          id: true,
          membershipStatus: true,
          membershipExpiresAt: true,
        },
      });
      if (!freshUser) throw new Error("USER_NOT_FOUND");

      await tx.membershipPayment.update({
        where: { id: payment.id },
        data: {
          status: parsed.data.decision,
          adminNote: parsed.data.adminNote || null,
          reviewedById: authCheck.session!.user.id,
          reviewedAt: new Date(),
        },
      });

      if (parsed.data.decision === "APPROVED") {
        // Never downgrade an existing active Lifetime pass to a finite expiry date,
        // and never extend stale expiry timestamps from non-ACTIVE statuses.
        const isAlreadyLifetime =
          freshUser.membershipStatus === "ACTIVE" && freshUser.membershipExpiresAt === null;
        const nextExpiry = isAlreadyLifetime
          ? null
          : computeNextExpiryDate(
              freshUser.membershipStatus === "ACTIVE" ? freshUser.membershipExpiresAt : null,
              payment.durationDays
            );
        await tx.user.update({
          where: { id: payment.userId },
          data: {
            membershipStatus: "ACTIVE",
            membershipExpiresAt: nextExpiry,
          },
        });
      } else {
        await tx.user.updateMany({
          where: { id: payment.userId, membershipStatus: "PENDING" },
          data: { membershipStatus: "UNPAID" },
        });
      }
    });

    revalidatePath("/dashboard/admin");
    revalidatePath("/activate");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: `payment.${parsed.data.decision.toLowerCase()}`,
      targetType: "MembershipPayment",
      targetId: parsed.data.paymentId,
      summary: `${parsed.data.decision} membership payment ${parsed.data.paymentId}${parsed.data.adminNote ? ` (${parsed.data.adminNote})` : ""}`,
    });
    return { success: true };
  } catch (err) {
    if (err instanceof Error && err.message === "ALREADY_REVIEWED") {
      return { success: false, error: "This payment has already been reviewed." };
    }
    if (err instanceof Error && err.message === "PAYMENT_NOT_FOUND") {
      return { success: false, error: "Payment submission not found." };
    }
    if (err instanceof Error && err.message === "USER_NOT_FOUND") {
      return { success: false, error: "User account for this payment no longer exists." };
    }
    console.error("Failed to review membership payment:", err);
    return { success: false, error: "Failed to review payment" };
  }
}

export async function setStudentMembership(
  userId: string,
  action: "GRANT_SEMESTER" | "GRANT_LIFETIME" | "REVOKE"
) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = z
    .object({
      userId: z.string().cuid(),
      action: z.enum(["GRANT_SEMESTER", "GRANT_LIFETIME", "REVOKE"]),
    })
    .safeParse({ userId, action });
  if (!parsed.success) {
    return { success: false, error: "Invalid membership update request" };
  }

  try {
    const liveMembership = await getLiveMembershipConfig();
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "User" WHERE "id" = ${parsed.data.userId} FOR UPDATE
      `;
      const target = await tx.user.findUnique({
        where: { id: parsed.data.userId },
        select: { id: true, role: true, membershipStatus: true, membershipExpiresAt: true },
      });
      if (!target) throw new Error("USER_NOT_FOUND");
      if (target.role !== "STUDENT") throw new Error("NON_STUDENT");

      const isAlreadyLifetime =
        target.membershipStatus === "ACTIVE" && target.membershipExpiresAt === null;

      let nextStatus: "ACTIVE" | "UNPAID" = "ACTIVE";
      let nextExpiry: Date | null = null;
      if (parsed.data.action === "GRANT_SEMESTER") {
        if (isAlreadyLifetime) {
          throw new Error("ALREADY_LIFETIME");
        }
        nextExpiry = computeNextExpiryDate(
          target.membershipStatus === "ACTIVE" ? target.membershipExpiresAt : null,
          liveMembership.semesterDurationDays
        );
      } else if (parsed.data.action === "GRANT_LIFETIME") {
        nextExpiry = null;
      } else {
        nextStatus = "UNPAID";
        nextExpiry = null;
      }

      await tx.user.update({
        where: { id: target.id },
        data: {
          membershipStatus: nextStatus,
          membershipExpiresAt: nextExpiry,
          ...(parsed.data.action === "REVOKE" ? { sessionVersion: { increment: 1 } } : {}),
        },
      });

      return { targetId: target.id, nextStatus, nextExpiry };
    });

    revalidatePath("/dashboard/admin");
    revalidatePath("/activate");
    await recordAdminAudit({
      adminId: authCheck.session.user.id,
      action: `membership.${parsed.data.action.toLowerCase()}`,
      targetType: "User",
      targetId: result.targetId,
      summary: `Manual Student Pass update (${parsed.data.action}) for user ${result.targetId}`,
    });
    return {
      success: true,
      membershipStatus: result.nextStatus,
      hasActiveMembership: result.nextStatus === "ACTIVE",
      membershipExpiresAt: result.nextExpiry ? formatDhakaDate(result.nextExpiry) : null,
    };
  } catch (err) {
    if (err instanceof Error && err.message === "USER_NOT_FOUND") {
      return { success: false, error: "User not found" };
    }
    if (err instanceof Error && err.message === "NON_STUDENT") {
      return { success: false, error: "Only STUDENT accounts have Student Pass billing." };
    }
    if (err instanceof Error && err.message === "ALREADY_LIFETIME") {
      return {
        success: false,
        error: "This student already holds a Lifetime Pass. Revoke first to change plan.",
      };
    }
    console.error("Failed to update student membership:", err);
    return { success: false, error: "Failed to update student pass" };
  }
}

const createAccessCodeSchema = z.object({
  customCode: z
    .string()
    .trim()
    .max(32)
    .regex(/^[a-zA-Z0-9_-]*$/, "Code may only contain letters, numbers, hyphens, and underscores")
    .refine(
      (val) => val.length === 0 || val.length >= 4,
      "Custom access code must be at least 4 characters (or leave blank to auto-generate)"
    )
    .optional(),
  planCode: z.enum(["SEMESTER", "LIFETIME"]),
  maxUses: z.coerce.number().int().min(1).max(500).default(1),
  note: z.string().trim().max(120).optional(),
});

export async function createAccessCode(rawInput: {
  customCode?: string;
  planCode: "SEMESTER" | "LIFETIME";
  maxUses: number;
  note?: string;
}) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  const parsed = createAccessCodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid access code settings" };
  }

  const generatedCode =
    parsed.data.customCode && parsed.data.customCode.length >= 4
      ? normalizeAccessCode(parsed.data.customCode)
      : `SEU-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  const liveMembership = await getLiveMembershipConfig();
  const durationDays =
    parsed.data.planCode === "SEMESTER" ? liveMembership.semesterDurationDays : null;

  try {
    const created = await prisma.accessCode.create({
      data: {
        code: generatedCode,
        planCode: parsed.data.planCode,
        durationDays,
        maxUses: parsed.data.maxUses,
        note: parsed.data.note || null,
        isActive: true,
      },
    });

    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: "access_code.create",
      targetType: "AccessCode",
      targetId: created.id,
      summary: `Created ${created.planCode} access code ${created.code} (maxUses=${created.maxUses}, durationDays=${created.durationDays ?? "lifetime"})`,
    });
    return {
      success: true,
      data: {
        id: created.id,
        code: created.code,
        planCode: created.planCode,
        durationDays: created.durationDays,
        maxUses: created.maxUses,
        usedCount: created.usedCount,
        isActive: created.isActive,
        note: created.note,
        expiresAt: null,
        createdAt: formatDhakaDate(created.createdAt),
      },
    };
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      return { success: false, error: `Access code "${generatedCode}" already exists.` };
    }
    console.error("Failed to create access code:", err);
    return { success: false, error: "Failed to create access code" };
  }
}

export async function toggleAccessCode(codeId: string, isActive: boolean) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  const parsed = z
    .object({ codeId: z.string().cuid(), isActive: z.boolean() })
    .safeParse({ codeId, isActive });
  if (!parsed.success) {
    return { success: false, error: "Invalid access code toggle request" };
  }

  try {
    await prisma.accessCode.update({
      where: { id: parsed.data.codeId },
      data: { isActive: parsed.data.isActive },
    });
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: parsed.data.isActive ? "access_code.enable" : "access_code.disable",
      targetType: "AccessCode",
      targetId: parsed.data.codeId,
      summary: `${parsed.data.isActive ? "Enabled" : "Disabled"} access code ${parsed.data.codeId}`,
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to toggle access code:", err);
    return { success: false, error: "Failed to update access code" };
  }
}

export async function syncOfficialSeuDirectory() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const [{ runFullSeuDirectorySync }, { syncOfficialSeuLiveSnapshotsToDb }] = await Promise.all([
      import("@/lib/seu-directory-sync"),
      import("@/lib/seu-live-sync"),
    ]);
    const result = await runFullSeuDirectorySync();
    try {
      const liveCounts = await syncOfficialSeuLiveSnapshotsToDb();
      if (liveCounts.noticesCount > 0) updateTag(CACHE_TAGS.seuNotices);
      if (liveCounts.calendarCount > 0) updateTag(CACHE_TAGS.seuCalendar);
      if (liveCounts.tuitionCount > 0) updateTag(CACHE_TAGS.seuTuition);
    } catch (liveErr) {
      console.error("Official SEU live snapshots sync warning:", liveErr);
      result.warnings.push("Live notices/calendar/tuition snapshot refresh partially failed.");
    }
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/faculty");
    revalidatePath("/tools/cover-page");
    revalidatePath("/tools/curriculum");
    revalidatePath("/tools/course-catalog");
    revalidatePath("/tools/seu-hub");
    revalidatePath("/tools/tuition");
    revalidatePath("/dashboard/events");
    revalidatePath("/dashboard/admin");
    await recordAdminAudit({
      adminId: authCheck.session!.user.id,
      action: "seu.directory.sync",
      targetType: "SeuSyncSnapshot",
      summary: `Manual SEU directory & live sync (+${result.facultyAdded} faculty, ${result.coursesUpserted} courses changed)`,
    });
    return { success: true, data: result };
  } catch (err) {
    console.error("Failed to sync official SEU data:", err);
    return {
      success: false,
      error: "Failed to sync official SEU data. Please try again in a few moments.",
    };
  }
}
