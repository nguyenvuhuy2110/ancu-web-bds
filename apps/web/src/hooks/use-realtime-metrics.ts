"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatRealtimeClock, formatRealtimeTime } from "@/lib/current-time";
import type { RealtimePlatformMetrics } from "@/lib/realtime-metrics";

export interface UseRealtimeMetricsResult {
  metrics: RealtimePlatformMetrics;
  isLive: boolean;
  /** Formatted `"HH:mm · DD/MM/YYYY"` in `Asia/Ho_Chi_Minh` */
  lastSyncLabel: string;
  /** Compact `"HH:mm"` in `Asia/Ho_Chi_Minh` */
  lastSyncTime: string;
  refresh: () => Promise<void>;
}

const MIN_POLL_INTERVAL_MS = 5_000;
const FOCUS_DEBOUNCE_MS = 3_000;

interface RealtimeApiResponse {
  ok?: boolean;
  metrics?: RealtimePlatformMetrics;
}

/**
 * Hydrates seamlessly from SSR `initial` metrics (zero hydration mismatch), then
 * refreshes live from `GET /api/metrics/realtime` on `pollIntervalMs`, tab visibility
 * regain, and window focus.
 */
export function useRealtimeMetrics(
  initial: RealtimePlatformMetrics,
  pollIntervalMs = 30_000,
): UseRealtimeMetricsResult {
  const [liveMetrics, setLiveMetrics] = useState<RealtimePlatformMetrics | null>(null);
  const [isLive, setIsLive] = useState<boolean>(true);
  const lastFetchAtRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef<boolean>(true);

  const safeIntervalMs = Math.max(MIN_POLL_INTERVAL_MS, pollIntervalMs);

  const metrics = useMemo(() => {
    if (liveMetrics && liveMetrics.updatedAt >= initial.updatedAt) {
      return liveMetrics;
    }
    return initial;
  }, [initial, liveMetrics]);

  const fetchLatest = useCallback(async (force = false) => {
    if (typeof window === "undefined") return;
    if (!force && document.visibilityState !== "visible") return;

    const now = Date.now();
    if (!force && now - lastFetchAtRef.current < FOCUS_DEBOUNCE_MS) return;
    lastFetchAtRef.current = now;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/metrics/realtime", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!response.ok) {
        if (mountedRef.current) setIsLive(false);
        return;
      }

      const payload = (await response.json()) as RealtimeApiResponse;
      if (mountedRef.current && payload?.ok && payload.metrics) {
        setLiveMetrics(payload.metrics);
        setIsLive(true);
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") {
        return;
      }
      if (mountedRef.current) {
        setIsLive(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === "visible") {
        void fetchLatest(false);
      }
    };

    // Perform an async post-hydration sync when tab is visible
    const initialSyncTimerId = window.setTimeout(() => {
      if (document.visibilityState === "visible") {
        void fetchLatest(true);
      }
    }, 0);

    const pollTimerId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLatest(true);
      }
    }, safeIntervalMs);

    document.addEventListener("visibilitychange", handleVisibleOrFocus);
    window.addEventListener("focus", handleVisibleOrFocus);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(initialSyncTimerId);
      window.clearInterval(pollTimerId);
      document.removeEventListener("visibilitychange", handleVisibleOrFocus);
      window.removeEventListener("focus", handleVisibleOrFocus);
      abortRef.current?.abort();
    };
  }, [fetchLatest, safeIntervalMs]);

  const refresh = useCallback(async () => {
    await fetchLatest(true);
  }, [fetchLatest]);

  const lastSyncLabel = useMemo(() => formatRealtimeClock(metrics.updatedAt), [metrics.updatedAt]);
  const lastSyncTime = useMemo(() => formatRealtimeTime(metrics.updatedAt), [metrics.updatedAt]);

  return {
    metrics,
    isLive,
    lastSyncLabel,
    lastSyncTime,
    refresh,
  };
}
