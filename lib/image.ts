/**
 * Image validation shared by upload paths.
 *
 * Never trust a client-supplied MIME type or file extension: decode the bytes
 * and check the magic number. SVG is intentionally not supported because it can
 * execute script when served from the application origin.
 */

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const MAX_AVATAR_BYTES = 300 * 1024;
// Keep JSON/base64 request bodies under common serverless platform limits.
// Base64 adds roughly 33% before JSON framing is counted.
export const MAX_VALIDATION_PHOTO_BYTES = 3 * 1024 * 1024;

export function detectImageType(buffer: Buffer): AllowedImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 6 && buffer.toString("ascii", 0, 3) === "GIF") {
    return "image/gif";
  }
  return null;
}

export interface ParsedImage {
  buffer: Buffer;
  contentType: AllowedImageType;
}

/**
 * Parse a `data:image/...;base64,...` URI, enforcing size and magic bytes.
 * Returns null when the input is malformed, too large, or not an allowed type.
 */
export function parseDataUriImage(input: string, maxBytes: number): ParsedImage | null {
  if (typeof input !== "string" || input.length === 0) return null;

  const match = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;

  const declaredType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.includes(declaredType as AllowedImageType)) return null;

  const encoded = match[2].replace(/\s/g, "");
  if (encoded.length > Math.ceil(maxBytes / 3) * 4 + 4) return null;

  let buffer: Buffer;
  try {
    buffer = Buffer.from(encoded, "base64");
  } catch {
    return null;
  }

  if (buffer.length === 0 || buffer.length > maxBytes) return null;

  const detected = detectImageType(buffer);
  if (!detected || detected !== declaredType) return null;

  return { buffer, contentType: detected };
}

/**
 * Validate raw bytes from a `File`/`FormData` upload.
 */
export function validateImageBuffer(buffer: Buffer, maxBytes: number): ParsedImage | null {
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  const detected = detectImageType(buffer);
  if (!detected) return null;
  return { buffer, contentType: detected };
}
