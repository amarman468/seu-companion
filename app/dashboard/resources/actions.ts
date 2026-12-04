"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { formatDhakaDate } from "@/lib/timezone";
import { revalidatePath } from "next/cache";

function isSafeHttpOrUploadUrl(rawUrl: string): boolean {
  if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(rawUrl) && !rawUrl.includes("..")) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function getResources(departmentCode?: string) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const whereClause: { isApproved: boolean; department?: { code: string } } = {
      isApproved: true,
    };

    if (departmentCode && departmentCode !== "ALL" && departmentCode !== "all") {
      whereClause.department = { code: departmentCode };
    }

    const resources = await prisma.resource.findMany({
      where: whereClause,
      include: {
        user: { select: { name: true } },
        department: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return {
      data: resources
        .filter((r) => isSafeHttpOrUploadUrl(r.fileUrl))
        .map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description || "",
          course: r.courseCode || "General",
          department: r.department?.code || "General",
          type: r.fileType as "pdf" | "doc" | "video" | "link",
          url: r.fileUrl,
          size: "Document",
          downloads: r.downloadCount,
          rating: r.rating,
          author: r.user?.name || "Student",
          uploadedAt: formatDhakaDate(r.createdAt),
        })),
    };
  } catch (err) {
    console.error("Failed to fetch resources:", err);
    return { error: "Failed to fetch resources" };
  }
}

const createResourceSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  description: z.string().trim().max(1000).optional(),
  courseCode: z.string().trim().max(20).optional(),
  departmentCode: z.string().trim().optional(),
  fileType: z.enum(["pdf", "doc", "video", "link"]).default("link"),
  fileUrl: z
    .string()
    .trim()
    .max(2000)
    .refine(isSafeHttpOrUploadUrl, { message: "Please enter a valid http(s) resource URL" }),
});

export async function createResource(rawData: z.infer<typeof createResourceSchema>) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const rl = await checkPersistentRateLimit(`create-resource:${session.user.id}`, {
      maxRequests: 10,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return { error: "Too many submissions. Please try again later." };
    }

    const parsed = createResourceSchema.safeParse(rawData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Invalid resource details" };
    }

    let departmentId: string | null = null;
    if (parsed.data.departmentCode && parsed.data.departmentCode !== "all") {
      const dept = await prisma.department.findUnique({
        where: { code: parsed.data.departmentCode },
      });
      if (dept) departmentId = dept.id;
    }

    const isAdmin = session.user.role === "ADMIN";

    await prisma.resource.create({
      data: {
        userId: session.user.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
        courseCode: parsed.data.courseCode || null,
        departmentId,
        fileUrl: parsed.data.fileUrl,
        fileType: parsed.data.fileType,
        isApproved: isAdmin, // Student-shared links go through Admin moderation queue
      },
    });

    revalidatePath("/dashboard/resources");
    revalidatePath("/dashboard/admin");
    return { success: true, pendingModeration: !isAdmin };
  } catch (err) {
    console.error("Failed to create resource:", err);
    return { error: "Failed to share resource" };
  }
}

export async function downloadResource(id: string) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role === "DRIVER") return { error: "Unauthorized" };

    const existing = await prisma.resource.findUnique({
      where: { id },
      select: { isApproved: true, fileUrl: true },
    });

    if (!existing || !existing.isApproved || !isSafeHttpOrUploadUrl(existing.fileUrl)) {
      return { error: "Resource not found" };
    }

    // Deduplicate download counter increments per user/resource per hour
    const rl = await checkPersistentRateLimit(`dl:${session.user.id}:${id}`, {
      maxRequests: 1,
      windowSeconds: 3600,
    });

    if (rl.success) {
      await prisma.resource.update({
        where: { id },
        data: { downloadCount: { increment: 1 } },
      });
    }

    return { success: true, url: existing.fileUrl };
  } catch {
    return { error: "Failed to process download" };
  }
}
