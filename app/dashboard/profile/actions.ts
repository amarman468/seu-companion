"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function updateProfileImage(base64Image: string) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return { error: "Unauthorized" };
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { image: base64Image },
    });

    return { success: true };
  } catch (error) {
    console.error("Error updating profile image:", error);
    return { error: "Failed to update profile image" };
  }
}
