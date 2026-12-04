"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guards";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { deleteStoredFile } from "@/lib/storage";
import { formatDhakaDate, formatDhakaTime } from "@/lib/timezone";

async function verifyAdmin() {
  const res = await requireAdmin();
  if (!res.ok) {
    return { authorized: false as const, error: res.error, session: null };
  }
  return { authorized: true as const, error: null, session: { user: res.user } };
}

export async function getAdminUsers() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        studentId: true,
        name: true,
        department: { select: { code: true } },
        batch: true,
        role: true,
        isBanned: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    return {
      success: true,
      currentAdminId: authCheck.session?.user?.id,
      data: users.map((u) => ({
        id: u.id,
        studentId: u.studentId || "N/A",
        name: u.name || "Unknown",
        department: u.department?.code || "N/A",
        batch: u.batch || "N/A",
        role: u.role,
        status: u.isBanned ? ("BANNED" as const) : ("ACTIVE" as const),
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
    const [flaggedReviews, unapprovedPosts, unapprovedResources] = await Promise.all([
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
      pendingReviewCount,
      pendingPostCount,
      pendingResourceCount,
      activeSessions,
      departmentsWithUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.post.count({ where: { isApproved: true } }),
      prisma.facultyReview.count({ where: { OR: [{ isApproved: false }, { isFlagged: true }] } }),
      prisma.post.count({ where: { isApproved: false } }),
      prisma.resource.count({ where: { isApproved: false } }),
      prisma.busSession.findMany({
        where: { isActive: true },
        include: {
          locations: { orderBy: { timestamp: "desc" }, take: 1 },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.department.findMany({
        select: {
          code: true,
          name: true,
          _count: { select: { users: true } },
        },
      }),
    ]);

    const routeMap = new Map(SEU_BUS_SCHEDULES.map((r) => [r.id, r.name]));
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

    const activeFleet = activeSessions.map((s) => ({
      sessionId: s.id,
      routeId: s.routeId,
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
        pendingReviews: pendingReviewCount + pendingPostCount + pendingResourceCount,
        activeDrivers: activeSessions.length,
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

  const inputResult = z.object({
    itemKey: z.string().trim().min(3).max(160),
    action: z.enum(["approved", "rejected"]),
  }).safeParse({ itemKey, action });
  if (!inputResult.success) {
    return { success: false, error: "Invalid moderation action" };
  }

  const dashIdx = inputResult.data.itemKey.indexOf("-");
  if (dashIdx <= 0 || dashIdx === inputResult.data.itemKey.length - 1) {
    return { success: false, error: "Invalid item ID format" };
  }
  const type = inputResult.data.itemKey.slice(0, dashIdx);
  const id = inputResult.data.itemKey.slice(dashIdx + 1);

  try {
    if (type === "review") {
      await prisma.$transaction(async (tx) => {
        const review = await tx.facultyReview.findUnique({
          where: { id },
          select: { facultyId: true },
        });
        if (!review) throw new Error("Moderation item not found");

        if (inputResult.data.action === "approved") {
          await tx.facultyReview.update({
            where: { id },
            data: { isApproved: true, isFlagged: false },
          });
        } else {
          await tx.facultyReview.delete({ where: { id } });
        }

        const stats = await tx.facultyReview.aggregate({
          where: { facultyId: review.facultyId, isApproved: true },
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
          where: { id: review.facultyId },
          data: {
            avgTeachingQuality: count > 0 ? Number(rawT.toFixed(1)) : 0,
            avgGradingFairness: count > 0 ? Number(rawG.toFixed(1)) : 0,
            avgHelpfulness: count > 0 ? Number(rawH.toFixed(1)) : 0,
            overallRating: count > 0 ? Number(((rawT + rawG + rawH) / 3).toFixed(1)) : 0,
            totalReviews: count,
          },
        });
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
    } else {
      return { success: false, error: "Unsupported moderation item type" };
    }

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/faculty");
    revalidatePath("/dashboard/forum");
    revalidatePath("/dashboard/resources");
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

  if (userId === authCheck.session.user.id) {
    return { success: false, error: "You cannot suspend your own admin account" };
  }

  try {
    const input = z.object({ userId: z.string().cuid(), targetBanned: z.boolean() }).safeParse({ userId, targetBanned });
    if (!input.success) return { success: false, error: "Invalid user status request" };

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isBanned: true, role: true },
    });

    if (!user) {
      return { success: false, error: "User not found" };
    }

    if (user.role === "ADMIN") {
      return { success: false, error: "Cannot suspend another administrator" };
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isBanned: input.data.targetBanned },
    });

    revalidatePath("/dashboard/admin");
    return { success: true, isBanned: updated.isBanned };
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

  try {
    const existing = await prisma.busSession.findUnique({ where: { id: sessionId } });
    if (existing?.validationPhotoUrl) {
      await deleteStoredFile(existing.validationPhotoUrl).catch(() => {});
    }
    await prisma.busSession.delete({ where: { id: sessionId } });
    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/bus");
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
});

export async function createAnnouncement(
  title: string,
  content: string,
  type: "GENERAL" | "EVENT" | "URGENT"
) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  const parsed = announcementSchema.safeParse({ title, content, type });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid announcement" };
  }

  try {
    const announcement = await prisma.announcement.create({
      data: {
        adminId: authCheck.session.user.id,
        title: parsed.data.title,
        content: parsed.data.content,
        type: parsed.data.type,
      },
    });

    revalidatePath("/dashboard/admin");
    revalidatePath("/dashboard/events");
    return { success: true, data: announcement };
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
    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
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
      },
      select: {
        id: true,
        name: true,
        role: true,
        isBanned: true,
        createdAt: true,
      },
    });

    revalidatePath("/dashboard/admin");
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
        joinedDate: formatDhakaDate(driver.createdAt),
      },
    };
  } catch (err) {
    console.error("Failed to create driver account:", err);
    return { success: false, error: "Failed to create driver account" };
  }
}

const roleChangeSchema = z.object({
  userId: z.string().min(1).max(64),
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
    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { role: true },
    });
    if (!target) {
      return { success: false, error: "User not found" };
    }
    if (target.role === "ADMIN") {
      return { success: false, error: "Cannot change another administrator's role" };
    }

    const updated = await prisma.user.update({
      where: { id: parsed.data.userId },
      data: { role: parsed.data.role },
      select: { role: true },
    });

    revalidatePath("/dashboard/admin");
    return { success: true, role: updated.role };
  } catch (err) {
    console.error("Failed to update user role:", err);
    return { success: false, error: "Failed to update user role" };
  }
}

export async function getAnnouncements() {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const announcements = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return {
      success: true,
      data: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        type: a.type,
        date: formatDhakaDate(a.createdAt),
        target: "All Departments",
      })),
    };
  } catch (err) {
    console.error("Failed to fetch announcements:", err);
    return { success: false, error: "Failed to fetch announcements" };
  }
}
