export interface HeadersLike {
  get(name: string): string | null;
}

/**
 * Chỉ bật khi ứng dụng chạy phía sau reverse proxy tin cậy (Cloudflare, Nginx, Vercel, ALB...).
 * Mặc định TẮT để tránh client tự giả mạo `X-Forwarded-For` vượt qua giới hạn tần suất.
 */
export function isTrustedProxyEnabled(): boolean {
  const raw = process.env.TRUST_PROXY?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

/**
 * Trích xuất địa chỉ IP client an toàn từ request headers.
 * - Khi `TRUST_PROXY=1|true`: ưu tiên `cf-connecting-ip`, sau đó phần tử đầu của `x-forwarded-for`, rồi `x-real-ip`.
 * - Khi `TRUST_PROXY` không bật: bỏ qua toàn bộ header forwarding dễ giả mạo và trả về `fallbackKey` (`"direct-local"`).
 */
export function extractClientIp(
  headersLike: HeadersLike | null | undefined,
  fallbackKey = "direct-local",
): string {
  if (!isTrustedProxyEnabled() || !headersLike) {
    return fallbackKey;
  }

  const cfIp = headersLike.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = headersLike.get("x-forwarded-for");
  const firstForwarded = forwarded?.split(",")[0]?.trim();
  if (firstForwarded) return firstForwarded;

  const realIp = headersLike.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return fallbackKey;
}
