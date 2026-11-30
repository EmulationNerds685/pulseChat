import {
  MAX_IMAGE_DIMENSION,
  type AllowedImageMime,
} from "../types/constants";

export type ImageInspectionResult =
  | {
      ok: true;
      mime: AllowedImageMime;
      width: number;
      height: number;
    }
  | {
      ok: false;
      error: string;
    };

function readUInt16BE(buf: Uint8Array, offset: number): number {
  return (buf[offset] << 8) | buf[offset + 1];
}

function readUInt16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readUInt32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

function inspectPng(buf: Uint8Array): ImageInspectionResult | null {
  if (
    buf.length < 24 ||
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  // IHDR chunk starts at byte 12 ("IHDR")
  if (
    buf[12] !== 0x49 ||
    buf[13] !== 0x48 ||
    buf[14] !== 0x44 ||
    buf[15] !== 0x52
  ) {
    return { ok: false, error: "Invalid PNG header." };
  }
  const width = readUInt32BE(buf, 16);
  const height = readUInt32BE(buf, 20);
  return validateDimensions("image/png", width, height);
}

function inspectGif(buf: Uint8Array): ImageInspectionResult | null {
  if (buf.length < 10) return null;
  const sig = String.fromCharCode(
    buf[0],
    buf[1],
    buf[2],
    buf[3],
    buf[4],
    buf[5]
  );
  if (sig !== "GIF87a" && sig !== "GIF89a") return null;
  const width = readUInt16LE(buf, 6);
  const height = readUInt16LE(buf, 8);
  return validateDimensions("image/gif", width, height);
}

function inspectWebp(buf: Uint8Array): ImageInspectionResult | null {
  if (buf.length < 30) return null;
  const riff = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
  const webp = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
  if (riff !== "RIFF" || webp !== "WEBP") return null;

  const chunk = String.fromCharCode(buf[12], buf[13], buf[14], buf[15]);
  if (chunk === "VP8X") {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return validateDimensions("image/webp", width, height);
  }
  if (chunk === "VP8 " && buf.length >= 30) {
    // Lossy VP8 bitstream starts at byte 20; frame header sync bytes 0x9d 0x01 0x2a at 23..25
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      return { ok: false, error: "Invalid WebP VP8 header." };
    }
    const width = readUInt16LE(buf, 26) & 0x3fff;
    const height = readUInt16LE(buf, 28) & 0x3fff;
    return validateDimensions("image/webp", width, height);
  }
  if (chunk === "VP8L" && buf.length >= 25) {
    if (buf[20] !== 0x2f) {
      return { ok: false, error: "Invalid WebP VP8L header." };
    }
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return validateDimensions("image/webp", width, height);
  }
  return { ok: false, error: "Unsupported WebP chunk format." };
}

function inspectJpeg(buf: Uint8Array): ImageInspectionResult | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    // Skip padding 0xFF bytes
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;

    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segmentLength = readUInt16BE(buf, offset);
    if (segmentLength < 2) {
      return { ok: false, error: "Malformed JPEG segment." };
    }

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (offset + 7 > buf.length) {
        return { ok: false, error: "Truncated JPEG SOF header." };
      }
      const height = readUInt16BE(buf, offset + 3);
      const width = readUInt16BE(buf, offset + 5);
      return validateDimensions("image/jpeg", width, height);
    }

    offset += segmentLength;
  }

  return { ok: false, error: "Could not read JPEG image dimensions." };
}

function validateDimensions(
  mime: AllowedImageMime,
  width: number,
  height: number
): ImageInspectionResult {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  ) {
    return { ok: false, error: "Image has invalid dimensions." };
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    return {
      ok: false,
      error: `Image dimensions (${width}x${height}) exceed the ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION} limit.`,
    };
  }
  return { ok: true, mime, width, height };
}

/**
 * Inspects the magic bytes and dimensions of an uploaded image buffer.
 * Supports PNG, JPEG, WebP, and GIF only.
 */
export function inspectImageHeader(buf: Uint8Array): ImageInspectionResult {
  if (!buf || buf.length < 10) {
    return { ok: false, error: "Uploaded file is too small or empty." };
  }

  const png = inspectPng(buf);
  if (png) return png;

  const jpeg = inspectJpeg(buf);
  if (jpeg) return jpeg;

  const webp = inspectWebp(buf);
  if (webp) return webp;

  const gif = inspectGif(buf);
  if (gif) return gif;

  return {
    ok: false,
    error: "Unsupported or corrupted image file (expected PNG, JPEG, WebP, or GIF).",
  };
}
