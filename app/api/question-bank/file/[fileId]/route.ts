import { NextRequest, NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { readPrivateFile } from "@/lib/storage";
import { z } from "zod";

const cuidSchema = z.string().cuid();

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const guard = await requireStudentOrAdmin();
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const rl = await checkPersistentRateLimit(`qbank-file:${guard.user.id}`, {
      maxRequests: 120,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: "File download rate limit reached. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const { fileId } = await context.params;
    if (!cuidSchema.safeParse(fileId).success) {
      return NextResponse.json({ error: "Invalid file ID" }, { status: 400 });
    }

    // Select metadata only so Blob-backed files never pull BYTEA payloads from Postgres
    const file = await prisma.questionPaperFile.findUnique({
      where: { id: fileId },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        storageKey: true,
        paper: { select: { id: true, isApproved: true } },
      },
    });

    if (!file || (!file.paper.isApproved && guard.user.role !== "ADMIN")) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    let body: BodyInit | null = null;
    if (file.storageKey) {
      const stored = await readPrivateFile(file.storageKey);
      if (stored) {
        body = stored.stream;
      }
    }

    // Backward-compatible fallback for legacy Postgres BYTEA rows
    if (!body) {
      const legacy = await prisma.questionPaperFile.findUnique({
        where: { id: file.id },
        select: { data: true },
      });
      if (legacy?.data) {
        body = new Uint8Array(legacy.data);
      }
    }

    if (!body) {
      return NextResponse.json({ error: "File content not found" }, { status: 404 });
    }

    const isDownload = req.nextUrl.searchParams.get("download") === "1";
    if (isDownload) {
      const userId = guard.user.id;
      const paperId = file.paper.id;
      after(async () => {
        try {
          const dlRl = await checkPersistentRateLimit(`qbank-dl:${userId}:${paperId}`, {
            maxRequests: 1,
            windowSeconds: 3600,
          });
          if (dlRl.success) {
            await prisma.questionPaper.update({
              where: { id: paperId },
              data: { downloads: { increment: 1 } },
            });
          }
        } catch {
          // Non-fatal download counter increment
        }
      });
    }

    const asciiSafeName =
      file.fileName
        .replace(/[^\x20-\x7E]/g, "_")
        .replace(/["\\\r\n;]/g, "_")
        .trim() || "document";
    const encodedName = encodeURIComponent(file.fileName.replace(/[\r\n]/g, "_"));
    const isImage = file.mimeType.startsWith("image/");
    const isPdf = file.mimeType === "application/pdf";
    const headers: Record<string, string> = {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${asciiSafeName}"; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    };

    if (body instanceof Uint8Array) {
      headers["Content-Length"] = String(body.byteLength);
    }

    if (isImage) {
      headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
    } else if (isPdf) {
      headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'self'";
    }

    return new NextResponse(body, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("Question bank file route error:", err);
    return NextResponse.json({ error: "Failed to load file" }, { status: 500 });
  }
}
