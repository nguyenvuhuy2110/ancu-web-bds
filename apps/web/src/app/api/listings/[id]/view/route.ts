import { NextResponse } from "next/server";
import { checkActionRateLimit } from "@/lib/action-rate-limit";
import { isPublicListingId } from "@/lib/queries";
import { mutateStore, readStore } from "@/lib/store";

const LISTING_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const BOT_USER_AGENT_RE =
  /googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|facebookexternalhit|twitterbot|linkedinbot|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|crawler|spider/i;

/**
 * Ghi nhận lượt xem thật của một tin công khai.
 * Không gọi revalidateTag("listings") ở đây: làm vậy sẽ xoá toàn bộ cache tin đăng sau MỖI lượt xem.
 * Số lượt xem hiển thị được cập nhật theo vòng đời cache thông thường (cacheLife) của các truy vấn.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const rl = await checkActionRateLimit("listing-view", 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const { id: rawId } = await context.params;
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!id || !LISTING_ID_RE.test(id)) {
    return NextResponse.json(
      { ok: false, error: "Mã tin đăng không hợp lệ." },
      { status: 400 },
    );
  }

  // Chỉ đếm lượt xem cho tin đang công khai — tránh ghi rác vào store với id tuỳ ý.
  if (!isPublicListingId(id)) {
    return NextResponse.json({ ok: false, error: "Không tìm thấy tin đăng." }, { status: 404 });
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  if (BOT_USER_AGENT_RE.test(userAgent)) {
    const currentViews = readStore().listingViews?.[id] ?? 0;
    return NextResponse.json({ ok: true, id, views: currentViews, ignored: true }, { status: 200 });
  }

  const views = mutateStore((store) => {
    if (!store.listingViews) {
      store.listingViews = {};
    }
    const next = (store.listingViews[id] ?? 0) + 1;
    store.listingViews[id] = next;
    return next;
  });

  return NextResponse.json({ ok: true, id, views }, { status: 200 });
}
