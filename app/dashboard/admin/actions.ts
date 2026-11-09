"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";

// Ensure the user is an admin before allowing any action
async function verifyAdmin() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") {
    return { authorized: false, error: "Unauthorized: Admin access required", session: null };
  }
  return { authorized: true, error: null, session };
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
    });

    return {
      success: true,
      data: users.map(u => ({
        id: u.id,
        studentId: u.studentId || "N/A",
        name: u.name || "Unknown",
        department: u.department?.code || "N/A",
        batch: u.batch || "N/A",
        role: u.role,
        status: u.isBanned ? "BANNED" as const : "ACTIVE" as const,
        joinedDate: u.createdAt.toLocaleDateString(),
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
    // Fetch pending/flagged reviews
    const flaggedReviews = await prisma.facultyReview.findMany({
      where: { OR: [{ isApproved: false }, { isFlagged: true }] },
      include: { user: true, faculty: true },
    });

    // Fetch unapproved posts
    const unapprovedPosts = await prisma.post.findMany({
      where: { isApproved: false },
      include: { user: true },
    });

    // Format them into a unified list
    const items = [
      ...flaggedReviews.map(r => ({
        id: `review-${r.id}`,
        type: "review" as const,
        title: `Faculty Review: ${r.faculty.name}`,
        author: r.user.name || "Unknown",
        authorId: r.user.id,
        flagReason: r.isFlagged ? "Flagged by users" : "Pending approval",
        date: r.createdAt.toLocaleDateString(),
        content: r.reviewText,
        status: (r.isApproved ? "approved" : "pending") as "approved" | "pending" | "rejected",
      })),
      ...unapprovedPosts.map(p => ({
        id: `post-${p.id}`,
        type: "post" as const,
        title: `Forum Post: ${p.title}`,
        author: p.isAnonymous ? "Anonymous" : (p.user.name || "Unknown"),
        authorId: p.user.id,
        flagReason: "Pending approval",
        date: p.createdAt.toLocaleDateString(),
        content: p.content,
        status: (p.isApproved ? "approved" : "pending") as "approved" | "pending" | "rejected",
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
    const totalUsers = await prisma.user.count();
    const activePosts = await prisma.post.count({ where: { isApproved: true } });
    const pendingReviews = await prisma.facultyReview.count({ where: { OR: [{ isApproved: false }, { isFlagged: true }] } });

    return {
      success: true,
      data: {
        totalUsers,
        activePosts,
        pendingReviews,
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

  const [type, id] = itemKey.split("-", 2);
  if (!type || !id) {
    return { success: false, error: "Invalid item ID format" };
  }

  try {
    if (type === "review") {
      const review = await prisma.facultyReview.findUnique({
        where: { id },
        select: { facultyId: true }
      });

      if (action === "approved") {
        await prisma.facultyReview.update({
          where: { id },
          data: { isApproved: true, isFlagged: false }
        });
      } else {
        await prisma.facultyReview.delete({
          where: { id }
        });
      }

      if (review?.facultyId) {
        const allReviews = await prisma.facultyReview.findMany({
          where: { facultyId: review.facultyId, isApproved: true },
          select: { teachingQuality: true, gradingFairness: true, helpfulness: true }
        });
        const count = allReviews.length;
        const avgT = count > 0 ? Number((allReviews.reduce((sum, r) => sum + r.teachingQuality, 0) / count).toFixed(1)) : 0;
        const avgG = count > 0 ? Number((allReviews.reduce((sum, r) => sum + r.gradingFairness, 0) / count).toFixed(1)) : 0;
        const avgH = count > 0 ? Number((allReviews.reduce((sum, r) => sum + r.helpfulness, 0) / count).toFixed(1)) : 0;
        const overall = count > 0 ? Number(((avgT + avgG + avgH) / 3).toFixed(1)) : 0;

        await prisma.faculty.update({
          where: { id: review.facultyId },
          data: {
            avgTeachingQuality: avgT,
            avgGradingFairness: avgG,
            avgHelpfulness: avgH,
            overallRating: overall,
            totalReviews: count
          }
        });
      }
    } else if (type === "post") {
      if (action === "approved") {
        await prisma.post.update({
          where: { id },
          data: { isApproved: true }
        });
      } else {
        await prisma.post.delete({
          where: { id }
        });
      }
    } else if (type === "resource") {
      if (action === "approved") {
        await prisma.resource.update({
          where: { id },
          data: { isApproved: true }
        });
      } else {
        await prisma.resource.delete({
          where: { id }
        });
      }
    }

    revalidatePath("/dashboard/admin");
    return { success: true };
  } catch (err) {
    console.error("Moderation action failed:", err);
    return { success: false, error: "Failed to apply moderation action" };
  }
}

export async function toggleUserBan(userId: string) {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized) {
    return { success: false, error: authCheck.error };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isBanned: true }
    });

    if (!user) {
      return { success: false, error: "User not found" };
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isBanned: !user.isBanned }
    });

    revalidatePath("/dashboard/admin");
    return { success: true, isBanned: updated.isBanned };
  } catch (err) {
    console.error("Failed to toggle user ban:", err);
    return { success: false, error: "Failed to update user status" };
  }
}

export async function createAnnouncement(title: string, content: string, type: "GENERAL" | "EVENT" | "URGENT") {
  const authCheck = await verifyAdmin();
  if (!authCheck.authorized || !authCheck.session?.user?.id) {
    return { success: false, error: authCheck.error };
  }

  try {
    const announcement = await prisma.announcement.create({
      data: {
        adminId: authCheck.session.user.id,
        title,
        content,
        type,
      }
    });

    revalidatePath("/dashboard/admin");
    return { success: true, data: announcement };
  } catch (err) {
    console.error("Failed to create announcement:", err);
    return { success: false, error: "Failed to publish announcement" };
  }
}

export async function getAnnouncements() {
  try {
    const announcements = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return {
      success: true,
      data: announcements.map(a => ({
        id: a.id,
        title: a.title,
        type: a.type,
        date: a.createdAt.toLocaleDateString(),
        target: "All Departments",
      })),
    };
  } catch (err) {
    console.error("Failed to fetch announcements:", err);
    return { success: false, error: "Failed to fetch announcements" };
  }
}
