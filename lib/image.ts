/**
 * Image validation shared by upload paths.
 *
 * Never trust a client-supplied MIME type or file extension: decode the bytes
 * and check the magic number. SVG is intentionally not supported because it can
 * execute script when served from the application origin.
 */

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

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

const PNG_METADATA_CHUNKS = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
const WEBP_METADATA_CHUNKS = new Set(["EXIF", "XMP "]);
const ALLOWED_GIF_APP_EXTENSIONS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0"]);

function stripJpegMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;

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

function stripPngMetadata(buffer: Buffer): Buffer {
  if (
    buffer.length < 8 ||
    buffer[0] !== 0x89 ||
    buffer[1] !== 0x50 ||
    buffer[2] !== 0x4e ||
    buffer[3] !== 0x47 ||
    buffer[4] !== 0x0d ||
    buffer[5] !== 0x0a ||
    buffer[6] !== 0x1a ||
    buffer[7] !== 0x0a
  ) {
    return buffer;
  }

  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;
  let stripped = false;
  let sawIend = false;

  while (offset + 12 <= buffer.length) {
    const dataLen = buffer.readUInt32BE(offset);
    if (dataLen > 0x7fffffff || offset + 12 + dataLen > buffer.length) {
      return buffer;
    }
    const chunkType = buffer.toString("ascii", offset + 4, offset + 8);
    const totalLen = 12 + dataLen;
    if (PNG_METADATA_CHUNKS.has(chunkType)) {
      stripped = true;
    } else {
      chunks.push(buffer.subarray(offset, offset + totalLen));
    }
    offset += totalLen;
    if (chunkType === "IEND") {
      sawIend = true;
      break;
    }
  }

  if (!sawIend || !stripped) return buffer;
  return Buffer.concat(chunks);
}

function stripWebpMetadata(buffer: Buffer): Buffer {
  if (
    buffer.length < 12 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP"
  ) {
    return buffer;
  }

  const declaredRiffSize = buffer.readUInt32LE(4);
  if (declaredRiffSize < 4 || 8 + declaredRiffSize > buffer.length) {
    return buffer;
  }
  const riffEnd = 8 + declaredRiffSize;

  const keptChunks: Buffer[] = [];
  let vp8xChunk: Buffer | null = null;
  let offset = 12;
  let stripped = false;

  while (offset + 8 <= riffEnd) {
    const fourcc = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + chunkSize > riffEnd) {
      return buffer;
    }
    const paddedEnd = Math.min(riffEnd, offset + 8 + chunkSize + (chunkSize & 1));

    if (WEBP_METADATA_CHUNKS.has(fourcc)) {
      stripped = true;
    } else if (fourcc === "VP8X" && chunkSize >= 10) {
      const vp8xCopy = Buffer.from(buffer.subarray(offset, paddedEnd));
      vp8xChunk = vp8xCopy;
      keptChunks.push(vp8xCopy);
    } else {
      keptChunks.push(buffer.subarray(offset, paddedEnd));
    }

    offset = paddedEnd;
  }

  if (!stripped) return buffer;

  // Clear EXIF (0x08) and XMP (0x04) feature flags in VP8X header byte
  if (vp8xChunk) {
    vp8xChunk[8] = vp8xChunk[8] & ~0x0c;
  }

  let payloadBytes = 4; // "WEBP"
  for (const chunk of keptChunks) {
    payloadBytes += chunk.length;
  }

  const header = Buffer.allocUnsafe(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(payloadBytes, 4);
  header.write("WEBP", 8, "ascii");

  return Buffer.concat([header, ...keptChunks]);
}

function skipGifSubBlocks(buffer: Buffer, startOffset: number): number {
  let pos = startOffset;
  while (pos < buffer.length) {
    const subLen = buffer[pos];
    pos += 1;
    if (subLen === 0) return pos;
    if (pos + subLen > buffer.length) return -1;
    pos += subLen;
  }
  return -1;
}

function stripGifMetadata(buffer: Buffer): Buffer {
  // Header (6 bytes) + Logical Screen Descriptor (7 bytes)
  if (buffer.length < 13) return buffer;
  const header = buffer.toString("ascii", 0, 6);
  if (header !== "GIF87a" && header !== "GIF89a") return buffer;

  const lsdPacked = buffer[10];
  const hasGct = (lsdPacked & 0x80) !== 0;
  const gctSize = hasGct ? 3 * (1 << ((lsdPacked & 0x07) + 1)) : 0;
  let offset = 13 + gctSize;
  if (offset > buffer.length) return buffer;

  const chunks: Buffer[] = [buffer.subarray(0, offset)];
  let stripped = false;
  let sawTrailer = false;

  while (offset < buffer.length) {
    const introducer = buffer[offset];

    // Trailer (0x3B): end of GIF data stream
    if (introducer === 0x3b) {
      chunks.push(buffer.subarray(offset, offset + 1));
      sawTrailer = true;
      break;
    }

    // Image Descriptor (0x2C) + optional Local Color Table + Table-Based Image Data
    if (introducer === 0x2c) {
      const blockStart = offset;
      if (offset + 10 > buffer.length) return buffer;
      const imgPacked = buffer[offset + 9];
      const hasLct = (imgPacked & 0x80) !== 0;
      const lctSize = hasLct ? 3 * (1 << ((imgPacked & 0x07) + 1)) : 0;
      offset += 10 + lctSize;
      // LZW Minimum Code Size (1 byte)
      if (offset + 1 > buffer.length) return buffer;
      offset += 1;
      const nextOffset = skipGifSubBlocks(buffer, offset);
      if (nextOffset === -1) return buffer;
      chunks.push(buffer.subarray(blockStart, nextOffset));
      offset = nextOffset;
      continue;
    }

    // Extension Introducer (0x21)
    if (introducer === 0x21) {
      const blockStart = offset;
      if (offset + 2 > buffer.length) return buffer;
      const label = buffer[offset + 1];
      offset += 2;

      // Graphic Control Extension (0xF9): preserve animation timing & transparency
      if (label === 0xf9) {
        if (offset >= buffer.length) return buffer;
        const blockSize = buffer[offset];
        if (offset + 1 + blockSize > buffer.length) return buffer;
        const nextOffset = skipGifSubBlocks(buffer, offset + 1 + blockSize);
        if (nextOffset === -1) return buffer;
        chunks.push(buffer.subarray(blockStart, nextOffset));
        offset = nextOffset;
        continue;
      }

      // Comment Extension (0xFE): strip
      if (label === 0xfe) {
        const nextOffset = skipGifSubBlocks(buffer, offset);
        if (nextOffset === -1) return buffer;
        stripped = true;
        offset = nextOffset;
        continue;
      }

      // Plain Text Extension (0x01): strip
      if (label === 0x01) {
        if (offset >= buffer.length) return buffer;
        const headerLen = buffer[offset];
        if (offset + 1 + headerLen > buffer.length) return buffer;
        const nextOffset = skipGifSubBlocks(buffer, offset + 1 + headerLen);
        if (nextOffset === -1) return buffer;
        stripped = true;
        offset = nextOffset;
        continue;
      }

      // Application Extension (0xFF): preserve only standard animation loop extensions
      if (label === 0xff) {
        if (offset >= buffer.length) return buffer;
        const blockSize = buffer[offset];
        if (offset + 1 + blockSize > buffer.length) return buffer;
        const appId = buffer.toString("ascii", offset + 1, offset + 1 + blockSize);
        let nextOffset = skipGifSubBlocks(buffer, offset + 1 + blockSize);
        if (nextOffset === -1) return buffer;
        // Handle Adobe XMP magic trailer's trailing second 0x00 byte if present
        if (appId === "XMP DataXMP" && nextOffset < buffer.length && buffer[nextOffset] === 0x00) {
          nextOffset += 1;
        }
        if (blockSize === 11 && ALLOWED_GIF_APP_EXTENSIONS.has(appId)) {
          chunks.push(buffer.subarray(blockStart, nextOffset));
        } else {
          stripped = true;
        }
        offset = nextOffset;
        continue;
      }

      // Unknown extension label — bail safely with original buffer
      return buffer;
    }

    // Unexpected block introducer — bail safely with original buffer
    return buffer;
  }

  if (!sawTrailer || !stripped) return buffer;
  return Buffer.concat(chunks);
}

/**
 * Strips EXIF/XMP/IPTC/text/comment/timestamp metadata from JPEG, PNG, WebP, and GIF buffers
 * so uploaded smartphone photos and animated images do not retain GPS coordinates or device metadata.
 */
export function stripImageMetadata(buffer: Buffer, contentType: AllowedImageType): Buffer {
  if (contentType === "image/jpeg") return stripJpegMetadata(buffer);
  if (contentType === "image/png") return stripPngMetadata(buffer);
  if (contentType === "image/webp") return stripWebpMetadata(buffer);
  if (contentType === "image/gif") return stripGifMetadata(buffer);
  return buffer;
}

export interface ParsedImage {
  buffer: Buffer;
  contentType: AllowedImageType;
}

export interface ParsedDataUriImage extends ParsedImage {
  mimeType: AllowedImageType;
  base64: string;
  byteLength: number;
}

/**
 * Parse a `data:image/...;base64,...` URI, enforcing size, magic bytes, and metadata stripping.
 * Returns null when the input is malformed, too large, or not an allowed type.
 */
export function parseDataUriImage(input: string, maxBytes: number): ParsedDataUriImage | null {
  if (typeof input !== "string" || input.length === 0) return null;
  if (input.length > Math.ceil(maxBytes / 3) * 4 + 256) return null;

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

  const strippedBuffer = stripImageMetadata(buffer, detected);
  return {
    buffer: strippedBuffer,
    contentType: detected,
    mimeType: detected,
    base64: strippedBuffer.toString("base64"),
    byteLength: strippedBuffer.length,
  };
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
