import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { extractClientIp } from "@/lib/client-ip";
import {
  findDuplicateMedia,
  ImageUploadError,
  processAndSaveUploadedImage,
} from "@/lib/image-upload";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";
import { readStore } from "@/lib/store";

const MAX_FILES_PER_REQUEST = 8;
const uploadRateLimiter = createDistributedRateLimiter("api:upload", 20, 60_000);

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers, "direct-local");
  const rl = await uploadRateLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Bạn đang tải ảnh lên quá nhanh. Vui lòng thử lại sau ít phút." },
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
      { error: "Vui lòng đăng nhập để tải hình ảnh lên hệ thống." },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu biểu mẫu tải lên không hợp lệ." },
      { status: 400 },
    );
  }

  const rawEntries = formData.getAll("files");
  const files = rawEntries.filter(
    (item): item is File =>
      typeof item === "object" && item !== null && "arrayBuffer" in item && "type" in item,
  );

  if (files.length === 0) {
    return NextResponse.json(
      { error: "Vui lòng chọn ít nhất một tệp ảnh hợp lệ để tải lên." },
      { status: 400 },
    );
  }

  if (files.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      { error: `Chỉ được tải lên tối đa ${MAX_FILES_PER_REQUEST} ảnh trong mỗi lượt.` },
      { status: 400 },
    );
  }

  const excludeListingId = String(formData.get("excludeListingId") ?? "").trim() || undefined;
  const store = readStore();

  try {
    const uploaded: Array<{
      url: string;
      pHash: string;
      width: number;
      height: number;
      duplicateOfListingId?: string;
    }> = [];

    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const processed = await processAndSaveUploadedImage(buffer, file.type);
      const dup = findDuplicateMedia(processed.pHash, store.mediaHashes, excludeListingId);
      uploaded.push({
        url: processed.url,
        pHash: processed.pHash,
        width: processed.width,
        height: processed.height,
        ...(dup ? { duplicateOfListingId: dup.listingId } : {}),
      });
    }

    return NextResponse.json({ files: uploaded }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof ImageUploadError
        ? err.message
        : "Không thể xử lý tệp ảnh tải lên. Vui lòng kiểm tra lại định dạng và dung lượng.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
