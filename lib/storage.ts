import "server-only";

import { randomUUID } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

/**
 * Storage abstraction for user uploads.
 *
 * - `STORAGE_DRIVER=local`  writes to disk. Public files go to `public/uploads`,
 *   private files go to `.uploads` (never served statically).
 * - `STORAGE_DRIVER=vercel` writes to Vercel Blob. Public blobs are served by
 *   their URL; private blobs are streamed through an authenticated route.
 *
 * If `STORAGE_DRIVER` is not set we use Vercel Blob when a token is present,
 * otherwise local disk (so `npm run dev` works with no cloud credentials).
 */

type StorageDriver = "local" | "vercel";

interface StoredPrivateFile {
  key: string;
}

const IMAGE_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const PRIVATE_FILE_EXTENSIONS: Record<string, string> = {
  ...IMAGE_MIME_EXTENSIONS,
  "application/pdf": "pdf",
};

function storageDriver(): StorageDriver {
  const configured = process.env.STORAGE_DRIVER?.toLowerCase();
  if (process.env.VERCEL && configured === "local") {
    throw new Error("Local file storage is not supported on Vercel. Configure private Blob storage.");
  }
  if (process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.VERCEL_OIDC_TOKEN) {
    throw new Error("Vercel storage is not configured. Set BLOB_READ_WRITE_TOKEN or enable Blob OIDC.");
  }
  if (process.env.VERCEL) return "vercel";
  if (configured === "local" || configured === "vercel") return configured;
  return process.env.BLOB_READ_WRITE_TOKEN ? "vercel" : "local";
}

export function isPrivateStorageReady(): boolean {
  try {
    storageDriver();
    return true;
  } catch {
    return false;
  }
}

function extensionForImageMime(contentType: string): string {
  const ext = IMAGE_MIME_EXTENSIONS[contentType];
  if (!ext) throw new Error(`Unsupported content type: ${contentType}`);
  return ext;
}

function extensionForPrivateFileMime(contentType: string): string {
  const ext = PRIVATE_FILE_EXTENSIONS[contentType];
  if (!ext) throw new Error(`Unsupported content type: ${contentType}`);
  return ext;
}

function safePrefix(prefix: string): string {
  return prefix.replace(/[^a-z0-9/_-]/gi, "").replace(/^\/+|\/+$/g, "") || "misc";
}

function localPublicRoot(): string {
  return path.join(process.cwd(), "public", "uploads");
}

function localPrivateRoot(): string {
  return path.join(process.cwd(), ".uploads");
}

async function storePrivateBuffer(
  buffer: Buffer,
  contentType: string,
  ext: string,
  prefix: string,
): Promise<StoredPrivateFile> {
  const key = `${safePrefix(prefix)}/${randomUUID()}.${ext}`;

  if (storageDriver() === "vercel") {
    const { put } = await import("@vercel/blob");
    await put(key, buffer, {
      access: "private",
      contentType,
      addRandomSuffix: false,
    });
    return { key };
  }

  const target = path.join(localPrivateRoot(), key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buffer);
  return { key };
}

export async function putPrivateImage(
  buffer: Buffer,
  contentType: string,
  prefix = "driver-photos",
): Promise<StoredPrivateFile> {
  const ext = extensionForImageMime(contentType);
  return storePrivateBuffer(buffer, contentType, ext, prefix);
}

export async function putPrivateFile(
  buffer: Buffer,
  contentType: string,
  prefix = "question-bank",
): Promise<StoredPrivateFile> {
  const ext = extensionForPrivateFileMime(contentType);
  return storePrivateBuffer(buffer, contentType, ext, prefix);
}

function isSafeStorageKey(key: string): boolean {
  if (!key || key.includes("\0") || key.includes("://") || key.startsWith("/") || key.includes("\\")) {
    return false;
  }
  const segments = key.split("/");
  return segments.every(
    (seg) => seg.length > 0 && seg !== "." && seg !== ".." && /^[a-zA-Z0-9._-]+$/.test(seg)
  );
}

export function isAllowedVercelBlobUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

function resolveWithinRoot(root: string, key: string): string | null {
  const normalized = key.replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) return null;
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(resolvedRoot, normalized);
  if (resolvedTarget === resolvedRoot || !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export async function readPrivateFile(
  key: string,
): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string } | null> {
  if (!isSafeStorageKey(key)) return null;

  if (storageDriver() === "vercel") {
    try {
      const { get } = await import("@vercel/blob");
      const result = await get(key, { access: "private" });
      if (!result || result.statusCode !== 200) return null;
      return { stream: result.stream, contentType: result.blob.contentType };
    } catch (err) {
      console.error("[storage] Failed to read private Vercel blob:", err);
      return null;
    }
  }

  const target = resolveWithinRoot(localPrivateRoot(), key);
  if (!target) return null;

  try {
    const buffer = await readFile(target);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(buffer));
        controller.close();
      },
    });
    const lower = target.toLowerCase();
    const contentType = lower.endsWith(".pdf")
      ? "application/pdf"
      : lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
          ? "image/webp"
          : lower.endsWith(".gif")
            ? "image/gif"
            : "image/jpeg";
    return { stream, contentType };
  } catch {
    return null;
  }
}

export async function deleteStoredFile(key: string): Promise<void> {
  if (!key) return;

  if (storageDriver() === "vercel") {
    if (!isSafeStorageKey(key) && !isAllowedVercelBlobUrl(key)) return;
    try {
      const { del } = await import("@vercel/blob");
      await del(key);
    } catch {
      // Ignore already-deleted or missing blob errors during cleanup
    }
    return;
  }

  if (!isSafeStorageKey(key)) return;

  const targets = [
    resolveWithinRoot(localPublicRoot(), key),
    resolveWithinRoot(localPrivateRoot(), key),
  ].filter((t): t is string => t !== null);

  await Promise.all(
    targets.map(async (target) => {
      try {
        await unlink(target);
      } catch {
        // Already gone.
      }
    }),
  );
}
