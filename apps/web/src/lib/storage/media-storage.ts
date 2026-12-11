import { createHash, createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { LISTINGS } from "../data/listings";
import { logger } from "../logger";
import { getStoragePaths, mutateStore, readStore } from "../store";

export const MEDIA_FILENAME_REGEX = /^[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png|avif)$/;

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
};

export interface S3Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  publicUrl: string;
}

export interface SavedMediaResult {
  url: string;
  storage: "s3" | "local";
  key: string;
}

export interface LocalMediaFile {
  buffer: Buffer;
  contentType: string;
  etag: string;
  size: number;
}

export interface OrphanCleanupResult {
  removedCount: number;
  removedFiles: string[];
  removedHashes: number;
}

export function isValidMediaFilename(filename: string): boolean {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return false;
  }
  return MEDIA_FILENAME_REGEX.test(filename);
}

export function getS3Config(): S3Config | null {
  const endpoint = process.env.S3_ENDPOINT?.trim().replace(/\/+$/, "");
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  const region = process.env.S3_REGION?.trim() || "auto";
  const publicUrl =
    process.env.S3_PUBLIC_URL?.trim().replace(/\/+$/, "") || `${endpoint}/${bucket}`;

  return {
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region,
    publicUrl,
  };
}

export function isS3Configured(): boolean {
  return getS3Config() !== null;
}

export function getMediaStorageMode(): "s3" | "local" {
  return isS3Configured() ? "s3" : "local";
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf-8").digest();
}

function encodeRfc3986Segment(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeCanonicalPath(path: string): string {
  return path
    .split("/")
    .map((seg) => encodeRfc3986Segment(seg))
    .join("/");
}

export function buildAwsSigV4Headers(params: {
  method: "PUT" | "DELETE";
  url: URL;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  payload: Buffer | string;
  contentType?: string;
  now?: Date;
}): Record<string, string> {
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.payload);

  const canonicalUri = encodeCanonicalPath(params.url.pathname || "/");
  const canonicalQuery = "";
  const canonicalHeaders =
    `host:${params.url.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf-8").digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...(params.contentType ? { "Content-Type": params.contentType } : {}),
  };
}

function buildS3ObjectUrl(config: S3Config, key: string): URL {
  const cleanKey = key.replace(/^\/+/, "");
  return new URL(`${config.endpoint}/${config.bucket}/${cleanKey}`);
}

async function putS3Object(
  config: S3Config,
  key: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const targetUrl = buildS3ObjectUrl(config, key);
  const headers = buildAwsSigV4Headers({
    method: "PUT",
    url: targetUrl,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    payload: buffer,
    contentType,
  });

  const res = await fetch(targetUrl, {
    method: "PUT",
    headers: {
      ...headers,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    logger.error("media-storage", "s3_put_failed", {
      status: res.status,
      key,
      detail: errText.slice(0, 200),
    });
    throw new Error(`S3/R2 upload failed with HTTP ${res.status}`);
  }

  return `${config.publicUrl}/${key.replace(/^\/+/, "")}`;
}

export async function deleteS3Object(key: string): Promise<boolean> {
  const config = getS3Config();
  if (!config) return false;

  const targetUrl = buildS3ObjectUrl(config, key);
  const headers = buildAwsSigV4Headers({
    method: "DELETE",
    url: targetUrl,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    payload: "",
  });

  const res = await fetch(targetUrl, {
    method: "DELETE",
    headers,
  });
  return res.ok || res.status === 404;
}

/**
 * Lưu buffer ảnh lên S3/Cloudflare R2 (khi đã cấu hình) hoặc vào thư mục volume bền vững
 * `UPLOAD_DIR` (`.data/uploads/<filename>`) và trả về URL công khai (`/api/media/<filename>`).
 */
export async function saveMediaBuffer(
  filename: string,
  buffer: Buffer,
  contentType = "image/webp",
): Promise<SavedMediaResult> {
  if (!isValidMediaFilename(filename)) {
    throw new Error(`Invalid media filename: ${filename}`);
  }

  const s3Config = getS3Config();
  if (s3Config) {
    const key = `uploads/${filename}`;
    const url = await putS3Object(s3Config, key, buffer, contentType);
    return { url, storage: "s3", key };
  }

  const { uploadDir } = getStoragePaths();
  await mkdir(uploadDir, { recursive: true });
  await writeFile(join(uploadDir, filename), buffer);

  return {
    url: `/api/media/${filename}`,
    storage: "local",
    key: filename,
  };
}

/**
 * Đọc tệp media đã lưu cục bộ từ `UPLOAD_DIR` với kiểm tra tên tệp nghiêm ngặt.
 */
export async function readLocalMedia(filename: string): Promise<LocalMediaFile | null> {
  if (!isValidMediaFilename(filename)) {
    return null;
  }

  const { uploadDir } = getStoragePaths();
  const fullPath = join(uploadDir, filename);
  if (!existsSync(fullPath)) {
    return null;
  }

  try {
    const buffer = await readFile(fullPath);
    const ext = extname(filename).toLowerCase();
    const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";
    const etag = `"${sha256Hex(buffer).slice(0, 24)}"`;
    return {
      buffer,
      contentType,
      etag,
      size: buffer.byteLength,
    };
  } catch {
    return null;
  }
}

function extractFilenameFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (trimmed.startsWith("/api/media/")) {
    const name = trimmed.slice("/api/media/".length).split("?")[0] ?? "";
    return isValidMediaFilename(name) ? name : null;
  }
  if (trimmed.startsWith("/uploads/")) {
    const name = trimmed.slice("/uploads/".length).split("?")[0] ?? "";
    return isValidMediaFilename(name) ? name : null;
  }
  return null;
}

/**
 * Xoá tệp ảnh rác trong `UPLOAD_DIR` và bản ghi `store.mediaHashes` không còn được tham chiếu
 * bởi bất kỳ tin đăng / dự án / bài viết / hội thoại nào và cũ hơn `olderThanMs`.
 */
export async function cleanupOrphanMedia(
  olderThanMs = 24 * 60 * 60 * 1000,
): Promise<OrphanCleanupResult> {
  const thresholdMs = Math.max(0, Number.isFinite(olderThanMs) ? olderThanMs : 24 * 60 * 60 * 1000);
  const now = Date.now();
  const store = readStore();

  const referencedUrls = new Set<string>();
  const referencedFilenames = new Set<string>();

  const trackUrl = (candidate?: string | null) => {
    if (!candidate) return;
    const trimmed = candidate.trim();
    if (!trimmed) return;
    referencedUrls.add(trimmed);
    const fname = extractFilenameFromUrl(trimmed);
    if (fname) referencedFilenames.add(fname);
  };

  for (const listing of LISTINGS) {
    for (const img of listing.images) trackUrl(img);
    trackUrl(listing.videoUrl);
    trackUrl(listing.blueprintImageUrl);
    trackUrl(listing.customBlueprint?.sourceImageUrl);
    for (const lvl of listing.customBlueprint?.levels ?? []) trackUrl(lvl.sourceImageUrl);
    for (const scene of listing.tourScenes ?? []) trackUrl(scene.src);
    for (const room of listing.linkedRooms ?? []) trackUrl(room.image);
  }
  for (const listing of store.customListings) {
    for (const img of listing.images) trackUrl(img);
    trackUrl(listing.videoUrl);
    trackUrl(listing.blueprintImageUrl);
    trackUrl(listing.customBlueprint?.sourceImageUrl);
    for (const lvl of listing.customBlueprint?.levels ?? []) trackUrl(lvl.sourceImageUrl);
    for (const scene of listing.tourScenes ?? []) trackUrl(scene.src);
    for (const room of listing.linkedRooms ?? []) trackUrl(room.image);
  }
  for (const project of store.projects) {
    trackUrl(project.coverImage);
    for (const img of project.images) trackUrl(img);
    trackUrl(project.videoUrl);
    for (const scene of project.tourScenes ?? []) trackUrl(scene.src);
  }
  for (const article of store.articles) {
    trackUrl(article.coverImage);
  }
  for (const conv of store.conversations) {
    trackUrl(conv.listingImage);
  }

  const { uploadDir } = getStoragePaths();
  const removedFiles: string[] = [];
  const removedFilenameSet = new Set<string>();

  if (existsSync(uploadDir)) {
    const entries = await readdir(uploadDir);
    for (const filename of entries) {
      if (!isValidMediaFilename(filename)) continue;
      if (referencedFilenames.has(filename)) continue;

      const filePath = join(uploadDir, filename);
      try {
        const info = await stat(filePath);
        if (!info.isFile()) continue;
        if (now - info.mtimeMs < thresholdMs) continue;

        await unlink(filePath);
        removedFiles.push(filename);
        removedFilenameSet.add(filename);
      } catch {
        // Skip files that disappeared concurrently
      }
    }
  }

  const validListingIds = new Set<string>([
    ...LISTINGS.map((l) => l.id),
    ...store.customListings.map((l) => l.id),
  ]);

  const removedHashes = mutateStore((latest) => {
    let pruned = 0;
    for (const [hash, entry] of Object.entries(latest.mediaHashes)) {
      if (!entry) {
        delete latest.mediaHashes[hash];
        pruned += 1;
        continue;
      }

      const fname = extractFilenameFromUrl(entry.url);
      const fileWasRemoved = fname !== null && removedFilenameSet.has(fname);
      const isReferenced =
        referencedUrls.has(entry.url.trim()) ||
        (fname !== null && referencedFilenames.has(fname));
      const listingMissing = !validListingIds.has(entry.listingId);
      const createdMs = Date.parse(entry.createdAt);
      const isOldEnough = Number.isNaN(createdMs) || now - createdMs >= thresholdMs;

      if (fileWasRemoved || (!isReferenced && listingMissing && isOldEnough)) {
        delete latest.mediaHashes[hash];
        pruned += 1;
      }
    }
    return pruned;
  });

  if (removedFiles.length > 0 || removedHashes > 0) {
    logger.info("media-storage", "orphan_cleanup_completed", {
      removedCount: removedFiles.length,
      removedHashes,
      olderThanMs: thresholdMs,
    });
  }

  return {
    removedCount: removedFiles.length,
    removedFiles,
    removedHashes,
  };
}
