interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

/**
 * Bộ giới hạn tần suất (fixed-window in-memory) cho API công khai & MCP.
 * Production nhiều instance: thay bằng Redis INCR + EXPIRE (đã khai báo trong infra/docker-compose.yml).
 */
export function createRateLimiter(limit = 120, windowMs = 60_000) {
  const buckets = new Map<string, Bucket>();

  return function check(key: string, now = Date.now()): RateLimitResult {
    // Dọn dẹp định kỳ nếu map quá lớn
    if (buckets.size > 5_000) {
      for (const [k, b] of buckets) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      const next: Bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, next);
      return { allowed: true, limit, remaining: limit - 1, resetAt: next.resetAt };
    }

    if (current.count >= limit) {
      return { allowed: false, limit, remaining: 0, resetAt: current.resetAt };
    }

    current.count += 1;
    return { allowed: true, limit, remaining: limit - current.count, resetAt: current.resetAt };
  };
}
