import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseDataUriImage, MAX_AVATAR_BYTES } from "@/lib/image";
import { readPrivateFile } from "@/lib/storage";

const ALLOWED_AVATAR_HOSTS = new Set(["lh3.googleusercontent.com"]);

function isAllowedRemoteAvatar(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (ALLOWED_AVATAR_HOSTS.has(parsed.hostname)) return true;
    if (parsed.hostname.endsWith(".public.blob.vercel-storage.com")) return true;
    return false;
  } catch {
    return false;
  }
}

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
      select: { image: true, updatedAt: true },
    });

    if (!user || !user.image) {
      return new NextResponse("Not Found", { status: 404 });
    }

    if (user.image.startsWith("private:avatars/")) {
      const stored = await readPrivateFile(user.image.slice("private:".length));
      if (!stored) return new NextResponse("Not Found", { status: 404 });
      return new NextResponse(stored.stream, {
        headers: {
          "Content-Type": stored.contentType,
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=300, stale-while-revalidate=3600",
        },
      });
    }

    // Validate base64 data URIs with magic-byte check (blocks SVG/XSS)
    if (user.image.startsWith("data:image/")) {
      const parsed = parseDataUriImage(user.image, MAX_AVATAR_BYTES);
      if (!parsed) {
        return new NextResponse("Invalid image format", { status: 400 });
      }
      return new NextResponse(new Uint8Array(parsed.buffer), {
        headers: {
          "Content-Type": parsed.contentType,
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=300, stale-while-revalidate=3600",
        },
      });
    }

    // Allow only trusted HTTPS avatar hosts (OAuth / Vercel Blob)
    if (user.image.startsWith("https://") && isAllowedRemoteAvatar(user.image)) {
      return NextResponse.redirect(user.image);
    }

    // Strict same-origin relative path under /uploads/ (prevents //evil.com open redirect)
    if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(user.image) && !user.image.includes("..")) {
      return NextResponse.redirect(new URL(user.image, req.nextUrl.origin));
    }

    return new NextResponse("Invalid image format", { status: 400 });
  } catch (error) {
    console.error("Avatar route error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
