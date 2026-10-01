"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

// Ensure the user is an admin before allowing any action
async function verifyAdmin() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") {
    throw new Error("Unauthorized: Admin access required");
  }
}

export async function getAdminUsers() {
  await verifyAdmin();
  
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
        status: u.isBanned ? "BANNED" : "ACTIVE",
        joinedDate: u.createdAt.toLocaleDateString(),
      })),
    };
  } catch (error) {
    console.error("Failed to fetch users", error);
    return { success: false, error: "Failed to fetch users" };
  }
}

export async function getModerationQueue() {
  await verifyAdmin();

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
        status: r.isApproved ? "approved" : "pending",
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
        status: p.isApproved ? "approved" : "pending",
      })),
    ];

    return { success: true, data: items };
  } catch (error) {
    console.error("Failed to fetch moderation queue", error);
    return { success: false, error: "Failed to fetch moderation queue" };
  }
}

export async function getAdminStats() {
  await verifyAdmin();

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
    return { success: false, error: "Failed to fetch stats" };
  }
}
