"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { parseDataUriImage, stripImageMetadata, MAX_AVATAR_BYTES } from "@/lib/image";
import { putPrivateImage, deleteStoredFile } from "@/lib/storage";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { assertPageWritable } from "@/lib/site-config";

export async function updateProfileImage(base64Image: string) {
  try {
    const authRes = await requireStudentOrAdmin();
    if (!authRes.ok) {
      return { error: authRes.error };
    }
    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable("/dashboard/profile", authRes.user.role, "Student Profile");
      if (readOnlyErr) return { error: readOnlyErr };
    }

    const parsed = parseDataUriImage(base64Image, MAX_AVATAR_BYTES);
    if (!parsed) {
      return { error: "Invalid image format or file exceeds 300KB limit" };
    }

    const rateLimit = await checkPersistentRateLimit(`avatar-update:${authRes.user.id}`, {
      maxRequests: 5,
      windowSeconds: 60 * 60,
    });
    if (!rateLimit.success) {
      return { error: "Photo update limit reached. Try again later." };
    }

    const sanitizedBuffer = stripImageMetadata(parsed.buffer, parsed.contentType);
    const stored = await putPrivateImage(sanitizedBuffer, parsed.contentType, "avatars");
    const storedImageRef = `private:${stored.key}`;

    let previousImage: string | null = null;
    let updatedAt: Date;

    try {
      const txResult = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${authRes.user.id} FOR UPDATE`;
        const current = await tx.user.findUnique({
          where: { id: authRes.user.id },
          select: { image: true },
        });
        const updated = await tx.user.update({
          where: { id: authRes.user.id },
          data: { image: storedImageRef },
          select: { updatedAt: true },
        });
        return { previousImage: current?.image ?? null, updatedAt: updated.updatedAt };
      });
      previousImage = txResult.previousImage;
      updatedAt = txResult.updatedAt;
    } catch (error) {
      await deleteStoredFile(stored.key).catch(() => {});
      throw error;
    }

    // Best-effort cleanup of previous avatar; never fail the request after DB update succeeded
    if (previousImage?.startsWith("private:avatars/")) {
      await deleteStoredFile(previousImage.slice("private:".length)).catch(() => {});
    } else if (previousImage?.startsWith("/uploads/avatars/")) {
      await deleteStoredFile(previousImage.replace(/^\/uploads\//, "")).catch(() => {});
    } else if (previousImage?.includes(".public.blob.vercel-storage.com/avatars/")) {
      await deleteStoredFile(previousImage).catch(() => {});
    }

    revalidatePath("/dashboard/profile");
    revalidatePath("/dashboard");
    return {
      success: true,
      url: `/api/avatar/${authRes.user.id}?v=${updatedAt.getTime()}`,
    };
  } catch (error) {
    console.error("Error updating profile image:", error);
    return { error: "Failed to update profile image" };
  }
}
