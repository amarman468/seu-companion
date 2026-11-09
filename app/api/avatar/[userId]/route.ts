import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;
    if (!userId) {
      return new NextResponse("User ID required", { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { image: true, name: true }
    });

    if (!user || !user.image) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Check if the image is a base64 data URI
    if (user.image.startsWith("data:image/")) {
      const match = user.image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        const contentType = match[1];
        const buffer = Buffer.from(match[2], "base64");
        return new NextResponse(buffer, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          },
        });
      }
    }

    // If it's a regular remote URL (e.g. OAuth provider avatar)
    if (user.image.startsWith("http://") || user.image.startsWith("https://")) {
      return NextResponse.redirect(user.image);
    }

    return new NextResponse("Invalid image format", { status: 400 });
  } catch (error) {
    console.error("Avatar route error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

