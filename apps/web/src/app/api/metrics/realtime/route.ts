import { NextRequest, NextResponse } from "next/server";
import { extractClientIp } from "@/lib/client-ip";
import { computeRealtimePlatformMetrics } from "@/lib/realtime-metrics";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

// Distributed rate limit: 60 requests / minute / IP
const realtimeMetricsRateLimiter = createDistributedRateLimiter(
  "api:metrics:realtime",
  60,
  60_000,
);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers, "direct-local");
  const rl = await realtimeMetricsRateLimiter.check(clientIp);

  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { ok: false, error: "Bạn đang làm mới số liệu quá nhanh. Vui lòng thử lại sau giây lát." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rl.limit),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  const metrics = await computeRealtimePlatformMetrics();

  return NextResponse.json(
    { ok: true, metrics },
    {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        "X-RateLimit-Limit": String(rl.limit),
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    },
  );
}
