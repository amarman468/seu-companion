"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { parseDataUriImage, MAX_AVATAR_BYTES } from "@/lib/image";
import { putPrivateImage, deleteStoredFile } from "@/lib/storage";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

export async function updateProfileImage(base64Image: string) {
  try {
    const session = await auth();

    if (!session?.user?.id || session.user.role === "DRIVER") {
      return { error: "Unauthorized" };
    }
    const rateLimit = await checkPersistentRateLimit(`avatar-update:${session.user.id}`, { maxRequests: 5, windowSeconds: 60 * 60 });
    if (!rateLimit.success) return { error: "Photo update limit reached. Try again later." };

    const parsed = parseDataUriImage(base64Image, MAX_AVATAR_BYTES);
    if (!parsed) {
      return { error: "Invalid image format or file exceeds 300KB limit" };
    }

    const existing = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { image: true },
    });

    const stored = await putPrivateImage(parsed.buffer, parsed.contentType, "avatars");
    const storedImageRef = `private:${stored.key}`;

    let updated: { updatedAt: Date };
    try {
      updated = await prisma.user.update({
        where: { id: session.user.id },
        data: { image: storedImageRef },
        select: { updatedAt: true },
      });
    } catch (error) {
      await deleteStoredFile(stored.key).catch(() => {});
      throw error;
    }

    // Clean up previous locally-stored or blob avatar if applicable
    if (existing?.image?.startsWith("private:avatars/")) {
      await deleteStoredFile(existing.image.slice("private:".length)).catch(() => {});
    } else if (existing?.image?.startsWith("/uploads/avatars/")) {
      await deleteStoredFile(existing.image.replace(/^\/uploads\//, ""));
    } else if (existing?.image?.includes(".public.blob.vercel-storage.com/avatars/")) {
      await deleteStoredFile(existing.image);
    }

    revalidatePath("/dashboard/profile");
    return {
      success: true,
      url: `/api/avatar/${session.user.id}?v=${updated.updatedAt.getTime()}`,
    };
  } catch (error) {
    console.error("Error updating profile image:", error);
    return { error: "Failed to update profile image" };
  }
}
