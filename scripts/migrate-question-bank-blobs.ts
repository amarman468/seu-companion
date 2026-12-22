import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function loadDotEnvIfPresent() {
  for (const fileName of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

function parseArgs(argv: string[]) {
  const dryRun = argv.includes("--dry-run");
  const allowLocal = argv.includes("--allow-local");
  const limitArg = argv.find((a) => a.startsWith("--limit="));
  const rawLimit = limitArg ? Number(limitArg.slice("--limit=".length)) : 0;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : Infinity;
  return { dryRun, allowLocal, limit };
}

async function uploadBuffer(
  buffer: Buffer,
  mimeType: string,
  useVercelBlob: boolean
): Promise<string> {
  const ext = EXT_BY_MIME[mimeType];
  if (!ext) throw new Error(`Unsupported MIME type: ${mimeType}`);
  const key = `question-bank/${randomUUID()}.${ext}`;

  if (useVercelBlob) {
    const { put } = await import("@vercel/blob");
    await put(key, buffer, {
      access: "private",
      contentType: mimeType,
      addRandomSuffix: false,
    });
    return key;
  }

  const target = path.join(process.cwd(), ".uploads", key);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, buffer);
  return key;
}

async function deleteUploadedBuffer(key: string, useVercelBlob: boolean): Promise<void> {
  if (useVercelBlob) {
    const { del } = await import("@vercel/blob");
    await del(key).catch(() => {});
    return;
  }
  const target = path.join(process.cwd(), ".uploads", key);
  await fsp.unlink(target).catch(() => {});
}

async function main() {
  loadDotEnvIfPresent();
  const { dryRun, allowLocal, limit } = parseArgs(process.argv.slice(2));

  const hasBlobToken = Boolean(
    process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN
  );
  const useVercelBlob = hasBlobToken && process.env.STORAGE_DRIVER?.toLowerCase() !== "local";

  if (!useVercelBlob && !allowLocal && !dryRun) {
    console.error(
      "Refusing to offload production DB rows to local disk without --allow-local.\n" +
        "Set BLOB_READ_WRITE_TOKEN to offload to private Vercel Blob, or pass --dry-run / --allow-local."
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const pendingCount = await prisma.questionPaperFile.count({
      where: { storageKey: null, data: { not: null } },
    });
    const pendingBytesAgg = await prisma.questionPaperFile.aggregate({
      where: { storageKey: null, data: { not: null } },
      _sum: { sizeBytes: true },
    });
    const pendingMb = ((pendingBytesAgg._sum.sizeBytes ?? 0) / (1024 * 1024)).toFixed(2);

    console.log(
      `[migrate-qbank-blobs] Target=${useVercelBlob ? "vercel-blob" : "local-.uploads"} ` +
        `Pending=${pendingCount} files (${pendingMb} MB)${dryRun ? " [DRY RUN]" : ""}`
    );

    if (dryRun || pendingCount === 0) return;

    const BATCH_SIZE = 20;
    let migrated = 0;
    let failed = 0;
    let reclaimedBytes = 0;
    let cursorId: string | undefined;

    while (migrated + failed < limit) {
      const remaining = Number.isFinite(limit) ? Math.min(BATCH_SIZE, limit - migrated - failed) : BATCH_SIZE;
      const rows = await prisma.questionPaperFile.findMany({
        where: {
          storageKey: null,
          data: { not: null },
          ...(cursorId ? { id: { gt: cursorId } } : {}),
        },
        select: { id: true, fileName: true, mimeType: true, sizeBytes: true, data: true },
        orderBy: { id: "asc" },
        take: remaining,
      });

      if (rows.length === 0) break;
      cursorId = rows[rows.length - 1].id;

      for (const row of rows) {
        if (!row.data) continue;
        let key: string | null = null;
        try {
          key = await uploadBuffer(Buffer.from(row.data), row.mimeType, useVercelBlob);
          await prisma.questionPaperFile.update({
            where: { id: row.id },
            data: { storageKey: key, data: null },
          });
          migrated++;
          reclaimedBytes += row.sizeBytes;
        } catch (err) {
          failed++;
          console.error(`[migrate-qbank-blobs] Failed file ${row.id} (${row.fileName}):`, err);
          if (key) {
            await deleteUploadedBuffer(key, useVercelBlob);
          }
        }
      }
    }

    console.log(
      `[migrate-qbank-blobs] Done: migrated=${migrated}, failed=${failed}, ` +
        `reclaimed=${(reclaimedBytes / (1024 * 1024)).toFixed(2)} MB`
    );
    if (failed > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[migrate-qbank-blobs] Fatal error:", err);
  process.exit(1);
});
