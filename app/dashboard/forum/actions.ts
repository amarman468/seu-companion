"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";
import { revalidatePath } from "next/cache";

export async function getPosts() {
  try {
    const posts = await prisma.post.findMany({
      where: { isApproved: true },
      include: {
        user: { select: { name: true } },
        department: { select: { code: true } },
        _count: { select: { comments: true } }
      },
      orderBy: { createdAt: "desc" }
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
        commentCount: post._count.comments,
        isAnonymous: post.isAnonymous,
        createdAt: post.createdAt.toLocaleDateString(),
      }))
    };
  } catch (error) {
    console.error("Failed to fetch posts:", error);
    return { error: "Failed to fetch posts" };
  }
}

const createPostSchema = z.object({
  title: z.string().min(5).max(150),
  content: z.string().min(10).max(5000),
  departmentCode: z.string().optional(),
  tags: z.array(z.string()).max(3),
  isAnonymous: z.boolean().default(false),
});

export async function createPost(data: z.infer<typeof createPostSchema>) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    const parsed = createPostSchema.safeParse(data);
    if (!parsed.success) return { error: "Invalid data format" };

    let departmentId = null;
    if (parsed.data.departmentCode && parsed.data.departmentCode !== "all") {
      const dept = await prisma.department.findUnique({
        where: { code: parsed.data.departmentCode }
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
      }
    });
    
    revalidatePath('/dashboard/forum');
    return { success: true, data: { id: post.id } };
  } catch (error) {
    console.error("Failed to create post:", error);
    return { error: "Failed to create post" };
  }
}

export async function getPost(postId: string) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        user: { select: { name: true, role: true, batch: true } },
        department: { select: { code: true } },
        comments: {
          include: {
            user: { select: { name: true, role: true, batch: true } }
          },
          orderBy: { createdAt: "asc" }
        },
        votes: userId ? { where: { userId } } : false
      }
    });

    if (!post || !post.isApproved) {
      return { error: "Post not found" };
    }

    const userVote = post.votes && post.votes.length > 0 ? (post.votes[0].type === "UP" ? "up" : "down") : undefined;

    return {
      data: {
        id: post.id,
        title: post.title,
        content: post.content,
        author: post.isAnonymous ? "Anonymous Student" : post.user?.name || "Student",
        authorRole: post.isAnonymous ? undefined : (post.user?.role === "ADMIN" ? "Admin" : post.user?.batch ? `Batch ${post.user.batch}` : undefined),
        department: post.department?.code || "General",
        tags: post.tags,
        createdAt: post.createdAt.toLocaleDateString(),
        upvotes: post.upvotes,
        downvotes: post.downvotes,
        isAnonymous: post.isAnonymous,
        userVoted: userVote as "up" | "down" | undefined,
        comments: post.comments.map(c => ({
          id: c.id,
          author: c.isAnonymous ? "Anonymous Student" : c.user?.name || "Student",
          authorRole: c.isAnonymous ? undefined : (c.user?.role === "ADMIN" ? "Admin" : c.user?.batch ? `Batch ${c.user.batch}` : undefined),
          isAnonymous: c.isAnonymous,
          content: c.content,
          createdAt: c.createdAt.toLocaleDateString(),
          upvotes: 0,
        }))
      }
    };
  } catch (error) {
    console.error("Failed to fetch post:", error);
    return { error: "Failed to fetch post" };
  }
}

export async function addComment(postId: string, content: string, isAnonymous = false) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    if (!content.trim() || content.length > 2000) {
      return { error: "Comment must be between 1 and 2000 characters" };
    }

    const comment = await prisma.comment.create({
      data: {
        postId,
        userId: session.user.id,
        content: content.trim(),
        isAnonymous,
      },
      include: {
        user: { select: { name: true, role: true, batch: true } }
      }
    });

    revalidatePath("/dashboard/forum");
    revalidatePath(`/dashboard/forum/${postId}`);

    return {
      success: true,
      data: {
        id: comment.id,
        author: comment.isAnonymous ? "Anonymous Student" : comment.user.name || "Student",
        authorRole: comment.isAnonymous ? undefined : (comment.user.role === "ADMIN" ? "Admin" : comment.user.batch ? `Batch ${comment.user.batch}` : undefined),
        isAnonymous: comment.isAnonymous,
        content: comment.content,
        createdAt: "Just now",
        upvotes: 0,
      }
    };
  } catch (error) {
    console.error("Failed to add comment:", error);
    return { error: "Failed to post comment" };
  }
}

export async function upvotePost(postId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };
    const userId = session.user.id;

    await prisma.$transaction(async (tx) => {
      const existingVote = await tx.postVote.findUnique({
        where: { userId_postId: { userId, postId } }
      });

      const post = await tx.post.findUnique({ where: { id: postId } });
      if (!post) throw new Error("Post not found");

      if (existingVote) {
        if (existingVote.type === "UP") {
          // Toggle off upvote
          await tx.postVote.delete({
            where: { id: existingVote.id }
          });
          await tx.post.update({
            where: { id: postId },
            data: { upvotes: Math.max(0, post.upvotes - 1) }
          });
        } else {
          // Change DOWN to UP
          await tx.postVote.update({
            where: { id: existingVote.id },
            data: { type: "UP" }
          });
          await tx.post.update({
            where: { id: postId },
            data: {
              upvotes: post.upvotes + 1,
              downvotes: Math.max(0, post.downvotes - 1)
            }
          });
        }
      } else {
        // New upvote
        await tx.postVote.create({
          data: { userId, postId, type: "UP" }
        });
        await tx.post.update({
          where: { id: postId },
          data: { upvotes: post.upvotes + 1 }
        });
      }
    });

    revalidatePath('/dashboard/forum');
    revalidatePath(`/dashboard/forum/${postId}`);
    return { success: true };
  } catch (err) {
    console.error("Upvote error:", err);
    return { error: "Failed to upvote" };
  }
}

export async function downvotePost(postId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };
    const userId = session.user.id;

    await prisma.$transaction(async (tx) => {
      const existingVote = await tx.postVote.findUnique({
        where: { userId_postId: { userId, postId } }
      });

      const post = await tx.post.findUnique({ where: { id: postId } });
      if (!post) throw new Error("Post not found");

      if (existingVote) {
        if (existingVote.type === "DOWN") {
          // Toggle off downvote
          await tx.postVote.delete({
            where: { id: existingVote.id }
          });
          await tx.post.update({
            where: { id: postId },
            data: { downvotes: Math.max(0, post.downvotes - 1) }
          });
        } else {
          // Change UP to DOWN
          await tx.postVote.update({
            where: { id: existingVote.id },
            data: { type: "DOWN" }
          });
          await tx.post.update({
            where: { id: postId },
            data: {
              downvotes: post.downvotes + 1,
              upvotes: Math.max(0, post.upvotes - 1)
            }
          });
        }
      } else {
        // New downvote
        await tx.postVote.create({
          data: { userId, postId, type: "DOWN" }
        });
        await tx.post.update({
          where: { id: postId },
          data: { downvotes: post.downvotes + 1 }
        });
      }
    });

    revalidatePath('/dashboard/forum');
    revalidatePath(`/dashboard/forum/${postId}`);
    return { success: true };
  } catch (err) {
    console.error("Downvote error:", err);
    return { error: "Failed to downvote" };
  }
}
