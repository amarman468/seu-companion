"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function getResources() {
  try {
    const resources = await prisma.resource.findMany({
      where: { isApproved: true },
      include: {
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" }
    });

    return {
      data: resources.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description || "",
        course: r.courseCode || "General",
        type: r.fileType as "pdf" | "doc" | "video" | "link", // Assuming simple mapped types
        url: r.fileUrl,
        size: "Unknown", // Can be calculated or stored in DB in the future
        downloads: r.downloadCount,
        rating: r.rating,
        author: r.user?.name || "Unknown",
        uploadedAt: r.createdAt.toLocaleDateString(),
      }))
    };
  } catch (err) {
    console.error("Failed to fetch resources:", err);
    return { error: "Failed to fetch resources" };
  }
}

export async function downloadResource(id: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) return { error: "Unauthorized" };

    // Increment download count
    await prisma.resource.update({
      where: { id },
      data: { downloadCount: { increment: 1 } }
    });

    return { success: true };
  } catch (err) {
    return { error: "Failed to process download" };
  }
}
