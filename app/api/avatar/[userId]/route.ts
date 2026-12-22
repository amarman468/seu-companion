import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseDataUriImage, MAX_AVATAR_BYTES } from "@/lib/image";
import { isAllowedVercelBlobUrl, readPrivateFile } from "@/lib/storage";
import { requireAuthenticatedUser } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { z } from "zod";

const PRIVATE_AVATAR_KEY_RE = /^private:avatars\/[a-zA-Z0-9._-]+$/;
const userIdSchema = z.string().cuid();

function isAllowedRemoteAvatar(rawUrl: string): boolean {
  if (isAllowedVercelBlobUrl(rawUrl)) return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    return (
      /^lh\d+\.googleusercontent\.com$/i.test(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const guard = await requireAuthenticatedUser();
    if (!guard.ok) {
      return new NextResponse(guard.error, { status: guard.status });
    }

    const { userId } = await params;
    const parsedId = userIdSchema.safeParse(userId);
    if (!parsedId.success) {
      return new NextResponse("Invalid user ID", { status: 400 });
    }

    const isSelf = guard.user.id === parsedId.data;
    const canViewCampusAvatars =
      guard.user.role === "ADMIN" ||
      (guard.user.role === "STUDENT" && guard.user.hasActiveMembership);

    // Enforce authorization BEFORE rate-limiting so unauthorized requests cannot burn self rate limits.
    // DRIVER and unpaid STUDENT accounts are strictly self-only.
    if (!isSelf && !canViewCampusAvatars) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const rateLimit = await checkPersistentRateLimit(`avatar:${guard.user.id}`, {
      maxRequests: 120,
      windowSeconds: 60,
    });
    if (!rateLimit.success) {
      return new NextResponse("Too Many Requests", { status: 429 });
    }

    const user = await prisma.user.findUnique({
      where: { id: parsedId.data },
      select: { image: true, role: true, isBanned: true },
    });

    if (!user || !user.image) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Active students may view non-banned STUDENT/ADMIN avatars, never DRIVER or banned accounts.
    if (
      !isSelf &&
      guard.user.role !== "ADMIN" &&
      (user.isBanned || (user.role !== "STUDENT" && user.role !== "ADMIN"))
    ) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    if (PRIVATE_AVATAR_KEY_RE.test(user.image) && !user.image.includes("..")) {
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
      const res = NextResponse.redirect(user.image);
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }

    // Strict same-origin relative path under /uploads/ (prevents //evil.com open redirect)
    if (/^\/uploads\/[a-zA-Z0-9/_.-]+$/.test(user.image) && !user.image.includes("..")) {
      const res = NextResponse.redirect(new URL(user.image, req.nextUrl.origin));
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }

    return new NextResponse("Invalid image format", { status: 400 });
  } catch (error) {
    console.error("Avatar route error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
