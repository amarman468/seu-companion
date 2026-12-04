"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { formatDhakaDate } from "@/lib/timezone";

export async function getPosts() {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const userId = session.user.id;

    const posts = await prisma.post.findMany({
      where: { isApproved: true },
      include: {
        user: { select: { name: true } },
        department: { select: { code: true } },
        _count: { select: { comments: true } },
        votes: { where: { userId }, select: { type: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return {
      data: posts.map((post) => ({
        id: post.id,
        title: post.title,
        content: post.content,
        author: post.isAnonymous ? "Anonymous" : post.user?.name || "Unknown",
        department: post.department?.code || "General",
        tags: post.tags,
        upvotes: post.upvotes,
        downvotes: post.downvotes,
        userVoted:
          post.votes.length > 0
            ? ((post.votes[0].type === "UP" ? "up" : "down") as "up" | "down")
            : null,
        commentCount: post._count.comments,
        isAnonymous: post.isAnonymous,
        createdAt: formatDhakaDate(post.createdAt),
      })),
    };
  } catch (error) {
    console.error("Failed to fetch posts:", error);
    return { error: "Failed to fetch posts" };
  }
}

const createPostSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(150),
  content: z.string().trim().min(10, "Content must be at least 10 characters").max(5000),
  departmentCode: z.string().optional(),
  tags: z.array(z.string().trim().max(24)).max(3),
  isAnonymous: z.boolean().default(false),
});

export async function createPost(data: z.infer<typeof createPostSchema>) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const rateLimit = await checkPersistentRateLimit(`forum-post:${session.user.id}`, {
      maxRequests: 5,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Posting limit reached. Try again later." };

    const parsed = createPostSchema.safeParse(data);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Invalid post data" };

    let departmentId = null;
    if (parsed.data.departmentCode && parsed.data.departmentCode !== "all") {
      const dept = await prisma.department.findUnique({
        where: { code: parsed.data.departmentCode },
      });
      if (dept) departmentId = dept.id;
    }

    const post = await prisma.post.create({
      data: {
        userId: session.user.id,
        title: parsed.data.title,
        content: parsed.data.content,
        tags: parsed.data.tags,
        isAnonymous: parsed.data.isAnonymous,
        departmentId,
      },
    });

    revalidatePath("/dashboard/forum");
    return { success: true, data: { id: post.id } };
  } catch (error) {
    console.error("Failed to create post:", error);
    return { error: "Failed to create post" };
  }
}

export async function getPost(postId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
    const userId = session.user.id;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        user: { select: { name: true, role: true, batch: true } },
        department: { select: { code: true } },
        comments: {
          include: {
            user: { select: { name: true, role: true, batch: true } },
          },
          orderBy: { createdAt: "asc" },
          take: 100,
        },
        votes: { where: { userId } },
      },
    });

    if (!post || !post.isApproved) {
      return { error: "Post not found" };
    }

    const userVote =
      post.votes && post.votes.length > 0
        ? (post.votes[0].type === "UP" ? "up" : "down")
        : undefined;

    return {
      data: {
        id: post.id,
        title: post.title,
        content: post.content,
        author: post.isAnonymous ? "Anonymous Student" : post.user?.name || "Student",
        authorRole: post.isAnonymous
          ? undefined
          : post.user?.role === "ADMIN"
            ? "Admin"
            : post.user?.batch
              ? `Batch ${post.user.batch}`
              : undefined,
        department: post.department?.code || "General",
        tags: post.tags,
        createdAt: formatDhakaDate(post.createdAt),
        upvotes: post.upvotes,
        downvotes: post.downvotes,
        isAnonymous: post.isAnonymous,
        userVoted: userVote as "up" | "down" | undefined,
        comments: post.comments.map((c) => ({
          id: c.id,
          author: c.isAnonymous ? "Anonymous Student" : c.user?.name || "Student",
          authorRole: c.isAnonymous
            ? undefined
            : c.user?.role === "ADMIN"
              ? "Admin"
              : c.user?.batch
                ? `Batch ${c.user.batch}`
                : undefined,
          isAnonymous: c.isAnonymous,
          content: c.content,
          createdAt: formatDhakaDate(c.createdAt),
          upvotes: 0,
        })),
      },
    };
  } catch (error) {
    console.error("Failed to fetch post:", error);
    return { error: "Failed to fetch post" };
  }
}

export async function addComment(postId: string, content: string, isAnonymous = false) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const parsedPostId = z.string().cuid().safeParse(postId);
    const parsedAnonymous = z.boolean().safeParse(isAnonymous);
    if (!parsedPostId.success || !parsedAnonymous.success || typeof content !== "string") {
      return { error: "Invalid comment input" };
    }
    const rateLimit = await checkPersistentRateLimit(`forum-comment:${session.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Comment limit reached. Try again later." };

    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 2000) {
      return { error: "Comment must be between 1 and 2000 characters" };
    }

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { isApproved: true },
    });
    if (!post || !post.isApproved) {
      return { error: "Post not found" };
    }

    const comment = await prisma.comment.create({
      data: {
        postId,
        userId: session.user.id,
        content: trimmed,
        isAnonymous,
      },
      include: {
        user: { select: { name: true, role: true, batch: true } },
      },
    });

    revalidatePath("/dashboard/forum");
    revalidatePath(`/dashboard/forum/${postId}`);

    return {
      success: true,
      data: {
        id: comment.id,
        author: comment.isAnonymous ? "Anonymous Student" : comment.user.name || "Student",
        authorRole: comment.isAnonymous
          ? undefined
          : comment.user.role === "ADMIN"
            ? "Admin"
            : comment.user.batch
              ? `Batch ${comment.user.batch}`
              : undefined,
        isAnonymous: comment.isAnonymous,
        content: comment.content,
        createdAt: "Just now",
        upvotes: 0,
      },
    };
  } catch (error) {
    console.error("Failed to add comment:", error);
    return { error: "Failed to post comment" };
  }
}

async function applyVote(postId: string, targetType: "UP" | "DOWN") {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };
  if (!z.string().cuid().safeParse(postId).success) return { error: "Invalid post ID" };
  const rateLimit = await checkPersistentRateLimit(`forum-vote:${session.user.id}`, {
    maxRequests: 120,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.success) return { error: "Voting limit reached. Try again later." };
  const userId = session.user.id;

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Post" WHERE "id" = ${postId} FOR UPDATE`;
    const post = await tx.post.findUnique({
      where: { id: postId },
      select: { id: true, isApproved: true },
    });
    if (!post || !post.isApproved) {
      throw new Error("Post not found");
    }

    const existingVote = await tx.postVote.findUnique({
      where: { userId_postId: { userId, postId } },
    });

    let nextUserVote: "up" | "down" | null = targetType === "UP" ? "up" : "down";

    if (existingVote) {
      if (existingVote.type === targetType) {
        await tx.postVote.delete({ where: { id: existingVote.id } });
        nextUserVote = null;
      } else {
        await tx.postVote.update({
          where: { id: existingVote.id },
          data: { type: targetType },
        });
      }
    } else {
      await tx.postVote.create({
        data: { userId, postId, type: targetType },
      });
    }

    // Recompute authoritative vote counts from PostVote inside the transaction to prevent race drift
    const [upCount, downCount] = await Promise.all([
      tx.postVote.count({ where: { postId, type: "UP" } }),
      tx.postVote.count({ where: { postId, type: "DOWN" } }),
    ]);

    const updatedPost = await tx.post.update({
      where: { id: postId },
      data: { upvotes: upCount, downvotes: downCount },
      select: { upvotes: true, downvotes: true },
    });

    return {
      upvotes: updatedPost.upvotes,
      downvotes: updatedPost.downvotes,
      userVote: nextUserVote,
    };
  });

  revalidatePath("/dashboard/forum");
  revalidatePath(`/dashboard/forum/${postId}`);
  return { success: true, ...result };
}

export async function upvotePost(postId: string) {
  try {
    return await applyVote(postId, "UP");
  } catch (err) {
    console.error("Upvote error:", err);
    return { error: "Failed to upvote" };
  }
}

export async function downvotePost(postId: string) {
  try {
    return await applyVote(postId, "DOWN");
  } catch (err) {
    console.error("Downvote error:", err);
    return { error: "Failed to downvote" };
  }
}
