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

export type StorageDriver = "local" | "vercel";

export interface StoredPublicFile {
  key: string;
  url: string;
}

export interface StoredPrivateFile {
  key: string;
}

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function storageDriver(): StorageDriver {
  const configured = process.env.STORAGE_DRIVER?.toLowerCase();
  if (configured === "local" || configured === "vercel") return configured;
  return process.env.BLOB_READ_WRITE_TOKEN ? "vercel" : "local";
}

export function extensionForMime(contentType: string): string {
  const ext = MIME_EXTENSIONS[contentType];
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

export async function putPublicImage(
  buffer: Buffer,
  contentType: string,
  prefix = "avatars",
): Promise<StoredPublicFile> {
  const ext = extensionForMime(contentType);
  const key = `${safePrefix(prefix)}/${randomUUID()}.${ext}`;

  if (storageDriver() === "vercel") {
    const { put } = await import("@vercel/blob");
    const blob = await put(key, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: false,
    });
    return { key: blob.pathname, url: blob.url };
  }

  const target = path.join(localPublicRoot(), key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buffer);
  return { key, url: `/uploads/${key}` };
}

export async function putPrivateImage(
  buffer: Buffer,
  contentType: string,
  prefix = "driver-photos",
): Promise<StoredPrivateFile> {
  const ext = extensionForMime(contentType);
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

export async function readPrivateFile(
  key: string,
): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string } | null> {
  if (storageDriver() === "vercel") {
    const { get } = await import("@vercel/blob");
    const result = await get(key, { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return { stream: result.stream, contentType: result.blob.contentType };
  }

  const normalized = key.replace(/^\/+/, "");
  const target = path.join(localPrivateRoot(), normalized);
  if (!target.startsWith(localPrivateRoot())) return null;

  try {
    const buffer = await readFile(target);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(buffer));
        controller.close();
      },
    });
    const contentType = normalized.endsWith(".png")
      ? "image/png"
      : normalized.endsWith(".webp")
        ? "image/webp"
        : normalized.endsWith(".gif")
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
    const { del } = await import("@vercel/blob");
    await del(key);
    return;
  }

  const normalized = key.replace(/^\/+/, "");
  const publicTarget = path.join(localPublicRoot(), normalized);
  const privateTarget = path.join(localPrivateRoot(), normalized);

  await Promise.all(
    [publicTarget, privateTarget].map(async (target) => {
      try {
        await unlink(target);
      } catch {
        // Already gone.
      }
    }),
  );
}
