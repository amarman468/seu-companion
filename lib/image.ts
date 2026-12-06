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
  if (buffer.length >= 6) {
    const gifHeader = buffer.toString("ascii", 0, 6);
    if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
      return "image/gif";
    }
  }
  return null;
}

/**
 * Strips EXIF/XMP/IPTC/Comment segments (APP1..APP15, COM) from JPEG buffers
 * so uploaded smartphone photos do not retain GPS coordinates or device metadata.
 * Non-JPEG buffers are returned unchanged.
 */
export function stripImageMetadata(buffer: Buffer, contentType: AllowedImageType): Buffer {
  if (contentType !== "image/jpeg" || buffer.length < 4) return buffer;
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;

  const chunks: Buffer[] = [buffer.subarray(0, 2)]; // SOI
  let offset = 2;

  while (offset + 1 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      // Unexpected byte stream — bail safely with original buffer.
      return buffer;
    }

    // Skip padding 0xFF bytes
    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset++;
    }
    if (offset >= buffer.length) break;

    const marker = buffer[offset];
    offset++;

    // Start of Scan (0xDA) or End of Image (0xD9): copy remainder verbatim
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(Buffer.from([0xff, marker]), buffer.subarray(offset));
      return Buffer.concat(chunks);
    }

    // Standalone markers without length field (RST0..RST7, TEM)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(Buffer.from([0xff, marker]));
      continue;
    }

    if (offset + 2 > buffer.length) return buffer;
    const segLen = buffer.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buffer.length) return buffer;

    // Strip APP1..APP15 (0xE1..0xEF, includes EXIF/XMP/ICC/IPTC) and COM (0xFE)
    const shouldStrip = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!shouldStrip) {
      chunks.push(Buffer.from([0xff, marker]), buffer.subarray(offset, offset + segLen));
    }
    offset += segLen;
  }

  return Buffer.concat(chunks);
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
