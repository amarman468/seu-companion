import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { readPrivateFile } from "@/lib/storage";

const cuidSchema = z.string().cuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const rl = await checkPersistentRateLimit(`tolet-photo:${guard.user.id}`, {
      maxRequests: 240,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: "Photo request limit reached. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const { photoId } = await context.params;
    if (!cuidSchema.safeParse(photoId).success) {
      return NextResponse.json({ error: "Invalid photo ID" }, { status: 400 });
    }

    // Select metadata only so Blob-backed photos never pull BYTEA payloads from Postgres
    const photo = await prisma.toLetPhoto.findUnique({
      where: { id: photoId },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        storageKey: true,
        listing: { select: { id: true, posterId: true, isApproved: true } },
      },
    });

    const canViewUnapproved =
      guard.user.role === "ADMIN" || photo?.listing.posterId === guard.user.id;

    if (!photo || (!photo.listing.isApproved && !canViewUnapproved)) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    let body: BodyInit | null = null;
    if (photo.storageKey) {
      const stored = await readPrivateFile(photo.storageKey);
      if (stored) {
        body = stored.stream;
      }
    }

    if (!body) {
      const legacy = await prisma.toLetPhoto.findUnique({
        where: { id: photo.id },
        select: { data: true },
      });
      if (legacy?.data) {
        body = new Uint8Array(legacy.data);
      }
    }

    if (!body) {
      return NextResponse.json({ error: "Photo content not found" }, { status: 404 });
    }

    const safeMime = photo.mimeType.startsWith("image/") ? photo.mimeType : "image/jpeg";
    const headers: Record<string, string> = {
      "Content-Type": safeMime,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=86400",
    };

    if (body instanceof Uint8Array) {
      headers["Content-Length"] = String(body.byteLength);
    }

    return new NextResponse(body, { status: 200, headers });
  } catch (err) {
    console.error("[to-let] Photo stream error:", err);
    return NextResponse.json({ error: "Failed to load photo" }, { status: 500 });
  }
}
