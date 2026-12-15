import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { z } from "zod";

const cuidSchema = z.string().cuid();

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { fileId } = await context.params;
  if (!cuidSchema.safeParse(fileId).success) {
    return NextResponse.json({ error: "Invalid file ID" }, { status: 400 });
  }

  const file = await prisma.questionPaperFile.findUnique({
    where: { id: fileId },
    include: {
      paper: { select: { id: true, isApproved: true } },
    },
  });

  if (!file || !file.paper.isApproved) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const isDownload = req.nextUrl.searchParams.get("download") === "1";
  if (isDownload) {
    void prisma.questionPaper
      .update({
        where: { id: file.paper.id },
        data: { downloads: { increment: 1 } },
      })
      .catch(() => {});
  }

  const safeName = file.fileName.replace(/["\\\r\n]/g, "_");
  return new NextResponse(new Uint8Array(file.data), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeName}"`,
      "Content-Length": String(file.sizeBytes),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
