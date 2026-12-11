import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { saveMediaBuffer } from "./storage/media-storage";
import type { StoreData } from "./store";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export class ImageUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageUploadError";
  }
}

const POPCOUNT_NIBBLE = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4] as const;

/**
 * Tính perceptual average hash 64-bit (8x8 grayscale -> 16 ký tự hex) phía server bằng sharp.
 * Luôn truyền Buffer trực tiếp để tương thích đường dẫn Unicode trên Windows.
 */
export async function computeServerImageAHash(buffer: Buffer): Promise<string> {
  const raw = await sharp(buffer)
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize(8, 8, { fit: "fill" })
    .grayscale()
    .removeAlpha()
    .raw()
    .toBuffer();

  let sum = 0;
  for (let i = 0; i < 64; i++) {
    sum += raw[i] ?? 0;
  }
  const mean = sum / 64;

  let hex = "";
  for (let i = 0; i < 64; i += 4) {
    const b0 = (raw[i] ?? 0) >= mean ? 8 : 0;
    const b1 = (raw[i + 1] ?? 0) >= mean ? 4 : 0;
    const b2 = (raw[i + 2] ?? 0) >= mean ? 2 : 0;
    const b3 = (raw[i + 3] ?? 0) >= mean ? 1 : 0;
    hex += (b0 | b1 | b2 | b3).toString(16);
  }
  return hex;
}

/**
 * Tính khoảng cách Hamming (số bit khác nhau) giữa hai chuỗi hex 16 ký tự (64-bit).
 */
export function hammingDistanceHex(a: string, b: string): number {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length !== 16 || cleanB.length !== 16) {
    return 64;
  }

  let distance = 0;
  for (let i = 0; i < 16; i++) {
    const na = Number.parseInt(cleanA[i], 16);
    const nb = Number.parseInt(cleanB[i], 16);
    if (Number.isNaN(na) || Number.isNaN(nb)) {
      return 64;
    }
    distance += POPCOUNT_NIBBLE[na ^ nb];
  }
  return distance;
}

export async function processAndSaveUploadedImage(
  buffer: Buffer,
  mimeType: string,
): Promise<{ url: string; pHash: string; width: number; height: number }> {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw new ImageUploadError(
      "Định dạng ảnh không được hỗ trợ. Vui lòng chọn tệp JPEG, PNG, WebP hoặc AVIF.",
    );
  }
  if (!buffer || buffer.byteLength === 0) {
    throw new ImageUploadError("Tệp ảnh trống hoặc không hợp lệ.");
  }
  if (buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageUploadError("Dung lượng ảnh vượt quá giới hạn tối đa 8MB cho mỗi tệp.");
  }

  let pHash: string;
  let data: Buffer;
  let width: number;
  let height: number;

  try {
    pHash = await computeServerImageAHash(buffer);
    const optimized = await sharp(buffer)
      .rotate()
      .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    data = optimized.data;
    width = optimized.info.width;
    height = optimized.info.height;
  } catch (err) {
    if (err instanceof ImageUploadError) throw err;
    throw new ImageUploadError("Không thể đọc dữ liệu hình ảnh. Vui lòng chọn tệp ảnh hợp lệ.");
  }

  const filename = `${Date.now()}-${randomUUID().slice(0, 8)}.webp`;
  const saved = await saveMediaBuffer(filename, data, "image/webp");

  return {
    url: saved.url,
    pHash,
    width,
    height,
  };
}

export interface DuplicateMediaMatch {
  listingId: string;
  url: string;
  pHash: string;
  distance: number;
}

export function findDuplicateMedia(
  pHash: string,
  mediaHashes: StoreData["mediaHashes"],
  excludeListingId?: string,
  maxDistance = 5,
): DuplicateMediaMatch | null {
  if (!pHash || !mediaHashes) return null;

  let best: DuplicateMediaMatch | null = null;
  for (const [existingHash, entry] of Object.entries(mediaHashes)) {
    if (!entry) continue;
    if (excludeListingId && entry.listingId === excludeListingId) continue;
    const distance = hammingDistanceHex(pHash, existingHash);
    if (distance <= maxDistance && (!best || distance < best.distance)) {
      best = {
        listingId: entry.listingId,
        url: entry.url,
        pHash: existingHash,
        distance,
      };
    }
  }
  return best;
}
