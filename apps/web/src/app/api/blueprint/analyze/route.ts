import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";
import {
  analyzeBlueprintImage,
  analyzeBlueprintImages,
  BlueprintAnalysisError,
  type MultiFloorImageInput,
} from "@/lib/blueprint-to-3d";
import { extractClientIp } from "@/lib/client-ip";
import type { BlueprintWallSensitivity } from "@/lib/floor-plan";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_UPLOAD_BYTES } from "@/lib/image-upload";
import { isSafeLocalMediaUrl } from "@/lib/listing-compliance";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";
import {
  isValidMediaFilename,
  readLocalMedia,
  saveMediaBuffer,
} from "@/lib/storage/media-storage";
import type { PropertyType } from "@/lib/types";

const MAX_BLUEPRINT_DIMENSION = 10_000;
const MAX_BLUEPRINT_FILES = 6;
const blueprintRateLimiter = createDistributedRateLimiter("api:blueprint-analyze", 20, 60_000);

const VALID_PROPERTY_TYPES = new Set<PropertyType>([
  "can-ho",
  "nha-pho",
  "biet-thu",
  "dat-nen",
  "van-phong",
]);

const VALID_SENSITIVITIES = new Set<BlueprintWallSensitivity>([
  "auto",
  "bold-cad",
  "light-lines",
  "autocad-gray",
]);

function parseOptionalNumber(raw: FormDataEntryValue | null): number | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

function isFileLike(val: FormDataEntryValue | null): val is File {
  return (
    typeof val === "object" &&
    val !== null &&
    "arrayBuffer" in val &&
    "type" in val
  );
}

function parseExistingSourceUrls(formData: FormData): string[] {
  const entries = formData.getAll("existingSourceUrls");
  const urls: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === "string" && isSafeLocalMediaUrl(item.trim())) {
              urls.push(item.trim());
            }
          }
        }
      } catch {
        // ignore invalid JSON
      }
    } else if (isSafeLocalMediaUrl(trimmed)) {
      urls.push(trimmed);
    }
  }
  return Array.from(new Set(urls)).slice(0, MAX_BLUEPRINT_FILES);
}

function parseFloorLabels(formData: FormData): string[] {
  const raw = formData.get("floorLabels");
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_BLUEPRINT_FILES)
      .map((s) => (typeof s === "string" ? s.trim().slice(0, 80) : ""));
  } catch {
    return [];
  }
}

async function loadExistingLocalMediaBuffer(url: string): Promise<Buffer | null> {
  if (!url.startsWith("/api/media/")) return null;
  const filename = url.slice("/api/media/".length).split("?")[0] ?? "";
  if (!isValidMediaFilename(filename)) return null;
  const found = await readLocalMedia(filename);
  return found?.buffer ?? null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers, "direct-local");
  const rl = await blueprintRateLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      {
        ok: false,
        error: "Bạn đang phân tích bản vẽ quá nhanh. Vui lòng thử lại sau ít phút.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rl.limit),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Vui lòng đăng nhập để tải và phân tích bản vẽ mặt bằng 3D." },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu biểu mẫu bản vẽ không hợp lệ." },
      { status: 400 },
    );
  }

  // Hỗ trợ: (1) nhiều tệp `files` (mỗi tệp 1 tầng), (2) 1 tệp `file` (1 tầng hoặc tự tách nhiều tầng),
  // hoặc (3) `existingSourceUrls` để phân tích lại bản vẽ đã lưu với độ nhạy tường khác mà không cần tải lại!
  const multiFiles = formData.getAll("files").filter(isFileLike);
  const singleFile = formData.get("file");
  const uploadedFiles: File[] =
    multiFiles.length > 0
      ? multiFiles.slice(0, MAX_BLUEPRINT_FILES)
      : isFileLike(singleFile)
        ? [singleFile]
        : [];

  const existingUrls = uploadedFiles.length === 0 ? parseExistingSourceUrls(formData) : [];
  const floorLabels = parseFloorLabels(formData);

  if (uploadedFiles.length === 0 && existingUrls.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Vui lòng chọn tệp ảnh bản vẽ mặt bằng (PNG, JPG, WebP hoặc AVIF)." },
      { status: 400 },
    );
  }

  const preparedInputs: MultiFloorImageInput[] = [];

  if (uploadedFiles.length > 0) {
    for (let i = 0; i < uploadedFiles.length; i++) {
      const file = uploadedFiles[i];
      const mime = String(file.type ?? "").trim().toLowerCase();
      if (
        mime &&
        !ALLOWED_IMAGE_MIME_TYPES.includes(mime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Định dạng ảnh bản vẽ chưa được hỗ trợ. Vui lòng chọn tệp PNG, JPG, WebP hoặc AVIF.",
          },
          { status: 400 },
        );
      }

      let buffer: Buffer;
      try {
        buffer = Buffer.from(await file.arrayBuffer());
      } catch {
        return NextResponse.json(
          { ok: false, error: "Không thể đọc dữ liệu tệp ảnh tải lên." },
          { status: 400 },
        );
      }

      if (!buffer || buffer.byteLength === 0) {
        return NextResponse.json(
          { ok: false, error: "Tệp ảnh bản vẽ trống hoặc không hợp lệ." },
          { status: 400 },
        );
      }
      if (buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Dung lượng mỗi ảnh bản vẽ vượt quá giới hạn tối đa 8MB." },
          { status: 400 },
        );
      }

      let webpBuffer: Buffer;
      try {
        const metadata = await sharp(buffer).metadata();
        const width = metadata.width ?? 0;
        const height = metadata.height ?? 0;
        if (width < 32 || height < 32) {
          return NextResponse.json(
            { ok: false, error: "Ảnh bản vẽ quá nhỏ (tối thiểu 32×32 px). Vui lòng tải bản vẽ rõ nét hơn." },
            { status: 400 },
          );
        }
        if (width > MAX_BLUEPRINT_DIMENSION || height > MAX_BLUEPRINT_DIMENSION) {
          return NextResponse.json(
            { ok: false, error: "Kích thước ảnh bản vẽ vượt quá giới hạn tối đa 10.000 px." },
            { status: 400 },
          );
        }

        webpBuffer = await sharp(buffer)
          .rotate()
          .flatten({ background: "#ffffff" })
          .resize({ width: 1800, height: 1600, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 88 })
          .toBuffer();
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error: "Tệp tải lên không phải hình ảnh hợp lệ hoặc bị hỏng. Vui lòng thử ảnh PNG/JPG/WebP khác.",
          },
          { status: 400 },
        );
      }

      const filename = `bp-${Date.now()}-${randomUUID().slice(0, 8)}.webp`;
      const saved = await saveMediaBuffer(filename, webpBuffer, "image/webp");
      preparedInputs.push({
        buffer,
        sourceImageUrl: saved.url,
        ...(floorLabels[i] ? { label: floorLabels[i] } : {}),
      });
    }
  } else {
    // Re-analyze existing uploaded blueprint URLs without re-uploading
    for (let i = 0; i < existingUrls.length; i++) {
      const url = existingUrls[i];
      const existingBuf = await loadExistingLocalMediaBuffer(url);
      if (!existingBuf) {
        return NextResponse.json(
          { ok: false, error: "Không tìm thấy ảnh bản vẽ đã tải lên để phân tích lại. Vui lòng tải lại ảnh." },
          { status: 400 },
        );
      }
      preparedInputs.push({
        buffer: existingBuf,
        sourceImageUrl: url,
        ...(floorLabels[i] ? { label: floorLabels[i] } : {}),
      });
    }
  }

  const areaM2 = parseOptionalNumber(formData.get("area"));
  const rawPropType = String(formData.get("propertyType") ?? "").trim() as PropertyType;
  const propertyType = VALID_PROPERTY_TYPES.has(rawPropType) ? rawPropType : undefined;
  const bedroomsHint = parseOptionalNumber(formData.get("bedrooms"));
  const bathroomsHint = parseOptionalNumber(formData.get("bathrooms"));
  const wallHeightM = parseOptionalNumber(formData.get("wallHeightM"));
  const floorCountHint = parseOptionalNumber(formData.get("floorCountHint"));
  const rawSensitivity = String(formData.get("sensitivity") ?? "").trim() as BlueprintWallSensitivity;
  const sensitivity: BlueprintWallSensitivity = VALID_SENSITIVITIES.has(rawSensitivity)
    ? rawSensitivity
    : "auto";

  try {
    const analysisOptions = {
      areaM2: areaM2 !== undefined && areaM2 >= 15 ? areaM2 : undefined,
      propertyType,
      bedroomsHint: bedroomsHint !== undefined && bedroomsHint >= 0 ? bedroomsHint : undefined,
      bathroomsHint: bathroomsHint !== undefined && bathroomsHint >= 0 ? bathroomsHint : undefined,
      wallHeightM: wallHeightM !== undefined ? wallHeightM : undefined,
      floorCountHint:
        floorCountHint !== undefined && floorCountHint >= 1 && floorCountHint <= MAX_BLUEPRINT_FILES
          ? Math.round(floorCountHint)
          : undefined,
      sensitivity,
    };

    const { blueprint, inferredMeta } =
      preparedInputs.length === 1
        ? await analyzeBlueprintImage(preparedInputs[0].buffer, {
            ...analysisOptions,
            sourceImageUrl: preparedInputs[0].sourceImageUrl,
          })
        : await analyzeBlueprintImages(preparedInputs, analysisOptions);

    const blueprintImageUrls = preparedInputs
      .map((p) => p.sourceImageUrl)
      .filter((u): u is string => Boolean(u));
    const blueprintImageUrl = blueprintImageUrls[0] ?? blueprint.sourceImageUrl ?? "";

    return NextResponse.json(
      {
        ok: true,
        blueprintImageUrl,
        blueprintImageUrls,
        blueprint,
        inferredMeta,
      },
      { status: 200 },
    );
  } catch (err) {
    const message =
      err instanceof BlueprintAnalysisError
        ? err.message
        : "Không thể phân tích bản vẽ mặt bằng này. Vui lòng thử ảnh rõ nét hơn.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
