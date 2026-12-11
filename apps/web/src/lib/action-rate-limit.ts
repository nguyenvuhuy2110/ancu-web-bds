import { headers } from "next/headers";
import { extractClientIp } from "./client-ip";
import { createDistributedRateLimiter, type DistributedRateLimiter } from "./redis-rate-limit";

const limiters = new Map<string, DistributedRateLimiter>();

async function getClientIp(): Promise<string> {
  try {
    const h = await headers();
    return extractClientIp(h, "direct-local");
  } catch {
    return "direct-local";
  }
}

/**
 * Giới hạn tần suất theo IP cho từng Server Action công khai / nhạy cảm.
 * Hỗ trợ Upstash Redis REST khi cấu hình, tự động fallback bộ nhớ cục bộ và khóa "direct-local" khi ngoài HTTP request.
 */
export async function checkActionRateLimit(
  actionName: string,
  limitPerMin = 20,
): Promise<{ allowed: boolean; remaining: number }> {
  const limiterKey = `${actionName}:${limitPerMin}`;
  let limiter = limiters.get(limiterKey);
  if (!limiter) {
    limiter = createDistributedRateLimiter(`action:${actionName}`, limitPerMin, 60_000);
    limiters.set(limiterKey, limiter);
  }
  const ip = await getClientIp();
  const result = await limiter.check(ip);
  return { allowed: result.allowed, remaining: result.remaining };
}

export async function assertActionRateLimit(actionName: string, limitPerMin = 20): Promise<void> {
  const { allowed } = await checkActionRateLimit(actionName, limitPerMin);
  if (!allowed) {
    throw new Error("RATE_LIMITED");
  }
}

export function resetActionRateLimits(): void {
  for (const limiter of limiters.values()) {
    limiter.reset();
  }
  limiters.clear();
}
