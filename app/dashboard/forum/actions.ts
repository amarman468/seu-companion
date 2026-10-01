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

export async function upvotePost(postId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    // In a real app, track user votes to prevent duplicate voting. 
    // For this prototype, simply increment.
    await prisma.post.update({
      where: { id: postId },
      data: { upvotes: { increment: 1 } }
    });
    revalidatePath('/dashboard/forum');
    return { success: true };
  } catch (error) {
    return { error: "Failed to upvote" };
  }
}

export async function downvotePost(postId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    await prisma.post.update({
      where: { id: postId },
      data: { downvotes: { increment: 1 } }
    });
    revalidatePath('/dashboard/forum');
    return { success: true };
  } catch (error) {
    return { error: "Failed to downvote" };
  }
}
