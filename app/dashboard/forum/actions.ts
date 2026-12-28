"use server";

import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabledForRole, getLiveUiConfig } from "@/lib/site-config";
import { DEFAULT_UI_CONFIG, type UiConfig } from "@/lib/site-config-types";
import { formatDhakaDate } from "@/lib/timezone";
import { FORUM_TAGS } from "@/lib/constants";

const cuidSchema = z.string().cuid();
const ALLOWED_FORUM_TAGS = new Set<string>(FORUM_TAGS);

async function safeGetLiveUiConfig(): Promise<UiConfig> {
  try {
    if (typeof getLiveUiConfig === "function") {
      const cfg = await getLiveUiConfig();
      if (cfg?.modules && cfg?.pageOverrides) return cfg;
    }
  } catch {
    // Fallback gracefully if site-config is mocked or temporarily unavailable
  }
  return DEFAULT_UI_CONFIG;
}

export async function getPosts() {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("forum", authRes.user.role))
    ) {
      return { error: "Student Forum is temporarily paused by the administrator." };
    }

    const userId = authRes.user.id;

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
        views: post.views,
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
  content: z.string().trim().min(10, "Content must be at least 10 characters").max(10000),
  departmentCode: z.string().trim().max(20).optional(),
  tags: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .refine((t) => ALLOWED_FORUM_TAGS.has(t), "Unsupported forum tag")
    )
    .max(3),
  isAnonymous: z.boolean().default(false),
});

export async function createPost(data: z.infer<typeof createPostSchema>) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("forum", authRes.user.role))
    ) {
      return { error: "Forum posting is temporarily paused by the administrator." };
    }

    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/forum"]?.isReadOnly) {
      return { error: "The Student Forum is currently set to read-only by Campus Admin." };
    }

    const parsed = createPostSchema.safeParse(data);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Invalid post data" };

    const maxPostLength = ui.modules.forum.maxPostLength;
    if (!isAdmin && parsed.data.content.length > maxPostLength) {
      return {
        error: `Post content cannot exceed ${maxPostLength.toLocaleString()} characters.`,
      };
    }

    if (!isAdmin && !ui.modules.forum.allowAnonymous && parsed.data.isAnonymous) {
      return { error: "Anonymous posting is currently disabled by Campus Admin." };
    }

    const rateLimit = await checkPersistentRateLimit(`forum-post:${authRes.user.id}`, {
      maxRequests: 5,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Posting limit reached. Try again later." };

    let departmentId = null;
    if (parsed.data.departmentCode && parsed.data.departmentCode !== "all") {
      const dept = await prisma.department.findUnique({
        where: { code: parsed.data.departmentCode },
      });
      if (dept) departmentId = dept.id;
    }

    const uniqueTags = Array.from(new Set(parsed.data.tags.map((t) => t.toLowerCase())));

    const post = await prisma.post.create({
      data: {
        userId: authRes.user.id,
        title: parsed.data.title,
        content: parsed.data.content,
        tags: uniqueTags,
        isAnonymous: parsed.data.isAnonymous,
        departmentId,
      },
    });

    revalidatePath("/dashboard/forum");
    revalidatePath("/dashboard");
    return { success: true, data: { id: post.id } };
  } catch (error) {
    console.error("Failed to create post:", error);
    return { error: "Failed to create post" };
  }
}

export async function getPost(postId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("forum", authRes.user.role))
    ) {
      return { error: "Student Forum is temporarily paused by the administrator." };
    }

    const parsedId = cuidSchema.safeParse(postId);
    if (!parsedId.success) return { error: "Post not found" };
    const userId = authRes.user.id;

    const post = await prisma.post.findUnique({
      where: { id: parsedId.data },
      include: {
        user: { select: { name: true, role: true, batch: true } },
        department: { select: { code: true } },
        _count: { select: { comments: true } },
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

    let nextViews = post.views;
    try {
      const viewRl = await checkPersistentRateLimit(`forum-view:${userId}:${post.id}`, {
        maxRequests: 1,
        windowSeconds: 1800,
      });
      if (viewRl.success) {
        const bumped = await prisma.post.update({
          where: { id: post.id },
          data: { views: { increment: 1 } },
          select: { views: true },
        });
        nextViews = bumped.views;
      }
    } catch {
      // Non-fatal if view bump fails
    }

    const userVote =
      post.votes && post.votes.length > 0
        ? post.votes[0].type === "UP"
          ? "up"
          : "down"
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
        views: nextViews,
        isAnonymous: post.isAnonymous,
        userVoted: userVote as "up" | "down" | undefined,
        totalComments: post._count.comments,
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
        })),
      },
    };
  } catch (error) {
    console.error("Failed to fetch post:", error);
    return { error: "Failed to fetch post" };
  }
}

export async function getMorePostComments(postId: string, cursorId: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("forum", authRes.user.role))
    ) {
      return { error: "Student Forum is temporarily paused by the administrator." };
    }

    const parsedPostId = cuidSchema.safeParse(postId);
    const parsedCursor = cuidSchema.safeParse(cursorId);
    if (!parsedPostId.success || !parsedCursor.success) {
      return { error: "Invalid pagination cursor" };
    }

    const post = await prisma.post.findUnique({
      where: { id: parsedPostId.data },
      select: { isApproved: true },
    });
    if (!post || !post.isApproved) return { error: "Post not found" };

    const comments = await prisma.comment.findMany({
      where: { postId: parsedPostId.data },
      include: {
        user: { select: { name: true, role: true, batch: true } },
      },
      orderBy: { createdAt: "asc" },
      cursor: { id: parsedCursor.data },
      skip: 1,
      take: 100,
    });

    return {
      data: comments.map((c) => ({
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
      })),
    };
  } catch (error) {
    console.error("Failed to fetch more comments:", error);
    return { error: "Failed to load more replies" };
  }
}

export async function addComment(postId: string, content: string, isAnonymous = false) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) return { error: authRes.error };

    const isAdmin = authRes.user.role === "ADMIN";
    if (
      typeof isFeatureEnabledForRole === "function" &&
      !(await isFeatureEnabledForRole("forum", authRes.user.role))
    ) {
      return { error: "Forum replies are temporarily paused by the administrator." };
    }
    const ui = await safeGetLiveUiConfig();
    if (!isAdmin && ui.pageOverrides["/dashboard/forum"]?.isReadOnly) {
      return { error: "The Student Forum is currently set to read-only by Campus Admin." };
    }

    const parsedPostId = cuidSchema.safeParse(postId);
    const parsedAnonymous = z.boolean().safeParse(isAnonymous);
    if (!parsedPostId.success || !parsedAnonymous.success || typeof content !== "string") {
      return { error: "Invalid comment input" };
    }

    if (!isAdmin && !ui.modules.forum.allowAnonymous && parsedAnonymous.data) {
      return { error: "Anonymous replies are currently disabled by Campus Admin." };
    }

    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 2000) {
      return { error: "Comment must be between 1 and 2000 characters" };
    }

    const rateLimit = await checkPersistentRateLimit(`forum-comment:${authRes.user.id}`, {
      maxRequests: 20,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) return { error: "Comment limit reached. Try again later." };

    const post = await prisma.post.findUnique({
      where: { id: parsedPostId.data },
      select: { isApproved: true },
    });
    if (!post || !post.isApproved) {
      return { error: "Post not found" };
    }

    const comment = await prisma.comment.create({
      data: {
        postId: parsedPostId.data,
        userId: authRes.user.id,
        content: trimmed,
        isAnonymous: parsedAnonymous.data,
      },
      include: {
        user: { select: { name: true, role: true, batch: true } },
      },
    });

    revalidatePath("/dashboard/forum");
    revalidatePath(`/dashboard/forum/${parsedPostId.data}`);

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
      },
    };
  } catch (error) {
    console.error("Failed to add comment:", error);
    return { error: "Failed to post comment" };
  }
}

async function applyVote(postId: string, targetType: "UP" | "DOWN") {
  const authRes = await requireStudentOrAdmin();
  if (!authRes.ok) return { error: authRes.error };

  const isAdmin = authRes.user.role === "ADMIN";
  if (
    typeof isFeatureEnabledForRole === "function" &&
    !(await isFeatureEnabledForRole("forum", authRes.user.role))
  ) {
    return { error: "Forum voting is temporarily paused by the administrator." };
  }
  const ui = await safeGetLiveUiConfig();
  if (!isAdmin && ui.pageOverrides["/dashboard/forum"]?.isReadOnly) {
    return { error: "The Student Forum is currently set to read-only by Campus Admin." };
  }

  const parsedId = cuidSchema.safeParse(postId);
  if (!parsedId.success) return { error: "Invalid post ID" };

  const rateLimit = await checkPersistentRateLimit(`forum-vote:${authRes.user.id}`, {
    maxRequests: 120,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.success) return { error: "Voting limit reached. Try again later." };
  const userId = authRes.user.id;
  const safePostId = parsedId.data;

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Post" WHERE "id" = ${safePostId} FOR UPDATE`;
    const post = await tx.post.findUnique({
      where: { id: safePostId },
      select: { id: true, isApproved: true },
    });
    if (!post || !post.isApproved) {
      throw new Error("Post not found");
    }

    const existingVote = await tx.postVote.findUnique({
      where: { userId_postId: { userId, postId: safePostId } },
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
        data: { userId, postId: safePostId, type: targetType },
      });
    }

    // Recompute authoritative vote counts from PostVote inside the transaction to prevent race drift
    const [upCount, downCount] = await Promise.all([
      tx.postVote.count({ where: { postId: safePostId, type: "UP" } }),
      tx.postVote.count({ where: { postId: safePostId, type: "DOWN" } }),
    ]);

    const updatedPost = await tx.post.update({
      where: { id: safePostId },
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
  revalidatePath(`/dashboard/forum/${safePostId}`);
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
