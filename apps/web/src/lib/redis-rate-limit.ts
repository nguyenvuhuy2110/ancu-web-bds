import { createRateLimiter, type RateLimitResult } from "./rate-limit";

export interface DistributedRateLimitResult extends RateLimitResult {
  backend: "upstash" | "memory";
}

export interface DistributedRateLimiter {
  check(key: string, now?: number): Promise<DistributedRateLimitResult>;
  reset(): void;
}

interface UpstashPipelineEntry {
  result?: unknown;
  error?: string;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function isUpstashRedisConfigured(): boolean {
  return getUpstashConfig() !== null;
}

/**
 * Gọi Upstash Redis REST pipeline (`INCR` + `PEXPIRE` + `PTTL`) cho giới hạn tần suất phân tán.
 * Trả về `null` nếu chưa cấu hình Upstash hoặc khi Redis gặp lỗi để caller tự động fallback về bộ nhớ cục bộ.
 */
export async function checkUpstashRateLimit(
  redisKey: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<DistributedRateLimitResult | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2_000);

  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, String(windowMs), "NX"],
        ["PTTL", redisKey],
      ]),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const entries = (await response.json()) as UpstashPipelineEntry[];
    if (!Array.isArray(entries) || entries.length === 0) {
      return null;
    }

    const count = Number(entries[0]?.result);
    if (!Number.isFinite(count) || count <= 0) {
      return null;
    }

    const ttlRaw = entries[2]?.result;
    const ttlMs = typeof ttlRaw === "number" && ttlRaw > 0 ? ttlRaw : windowMs;
    const allowed = count <= limit;
    const remaining = Math.max(0, limit - count);

    return {
      allowed,
      limit,
      remaining,
      resetAt: now + ttlMs,
      backend: "upstash",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Bộ giới hạn tần suất phân tán hỗ trợ Upstash Redis REST, tự động fallback về in-memory khi chưa cấu hình hoặc lỗi mạng.
 */
export function createDistributedRateLimiter(
  namespace: string,
  limit = 60,
  windowMs = 60_000,
): DistributedRateLimiter {
  let localCheck = createRateLimiter(limit, windowMs);

  return {
    async check(key: string, now = Date.now()): Promise<DistributedRateLimitResult> {
      const redisKey = `ancu:rl:${namespace}:${key}`;
      const remote = await checkUpstashRateLimit(redisKey, limit, windowMs, now);
      if (remote) {
        return remote;
      }
      const local = localCheck(key, now);
      return { ...local, backend: "memory" };
    },
    reset() {
      localCheck = createRateLimiter(limit, windowMs);
    },
  };
}
