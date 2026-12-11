import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connection, NextResponse } from "next/server";
import { getProductionConfigDiagnostics } from "@/lib/config-diagnostics";
import { checkPostgresHealth } from "@/lib/db/postgres-adapter";
import { logger } from "@/lib/logger";
import { getAllListings } from "@/lib/queries";
import { getMediaStorageMode } from "@/lib/storage/media-storage";
import { getStoragePaths, readStore } from "@/lib/store";

let loggedConfigWarningsSignature: string | null = null;

interface DirProbeResult {
  writable: boolean;
  error?: string;
}

interface RedisHealthResult {
  configured: boolean;
  mode: "upstash-rest" | "tcp" | "memory";
  status: "disabled" | "ok" | "configured" | "error";
  latencyMs?: number;
  error?: string;
}

function probeDirectoryWritable(dirPath: string): DirProbeResult {
  const probePath = join(
    dirPath,
    `.healthcheck-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`,
  );
  try {
    mkdirSync(dirPath, { recursive: true });
    writeFileSync(probePath, "ok", "utf-8");
    unlinkSync(probePath);
    return { writable: true };
  } catch (error) {
    try {
      if (existsSync(probePath)) unlinkSync(probePath);
    } catch {
      // Ignore probe cleanup error
    }
    return {
      writable: false,
      error: error instanceof Error ? error.message : "Directory not writable",
    };
  }
}

function countDailyBackups(backupDir: string): number {
  try {
    if (!existsSync(backupDir)) return 0;
    return readdirSync(backupDir).filter((name) =>
      /^store-\d{4}-\d{2}-\d{2}\.json$/.test(name),
    ).length;
  } catch {
    return 0;
  }
}

async function checkRedisHealth(): Promise<RedisHealthResult> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    if (typeof timer.unref === "function") timer.unref();
    try {
      const res = await fetch(`${restUrl}/ping`, {
        method: "GET",
        headers: { Authorization: `Bearer ${restToken}` },
        signal: controller.signal,
      });
      return {
        configured: true,
        mode: "upstash-rest",
        status: res.ok ? "ok" : "error",
        latencyMs: Date.now() - start,
        ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
      };
    } catch (error) {
      return {
        configured: true,
        mode: "upstash-rest",
        status: "error",
        latencyMs: Date.now() - start,
        error: error instanceof Error ? error.message : "Redis ping failed",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (process.env.REDIS_URL?.trim()) {
    return {
      configured: true,
      mode: "tcp",
      status: "configured",
    };
  }

  return {
    configured: false,
    mode: "memory",
    status: "disabled",
  };
}

/** Deep Health Check endpoint cho giám sát uptime (>= 99.9%) & load balancer */
export async function GET() {
  await connection();

  const paths = getStoragePaths();
  const storageMode = getMediaStorageMode();
  const diagnostics = getProductionConfigDiagnostics();

  let storeReadable = false;
  let storeReadError: string | undefined;
  let projectCount = 0;
  let guideCount = 0;
  try {
    const store = readStore();
    storeReadable = Array.isArray(store.users) && typeof store.settings?.hotline === "string";
    projectCount = Array.isArray(store.projects) ? store.projects.length : 0;
    guideCount = Array.isArray(store.articles)
      ? store.articles.filter((a) => (a.status ?? "published") === "published").length
      : 0;
  } catch (error) {
    storeReadError = error instanceof Error ? error.message : "Store unreadable";
  }

  const storeProbe = probeDirectoryWritable(paths.dataDir);
  const uploadProbe = probeDirectoryWritable(paths.uploadDir);
  const backupCount = countDailyBackups(paths.backupDir);

  const [listings, postgres, redis] = await Promise.all([
    getAllListings().catch(() => []),
    checkPostgresHealth(),
    checkRedisHealth(),
  ]);

  const postgresReady = postgres.status === "disabled" || postgres.status === "ok";
  const redisReady =
    redis.status === "disabled" || redis.status === "ok" || redis.status === "configured";
  const uploadsReady = storageMode === "s3" || uploadProbe.writable;

  const isHealthy =
    storeReadable && storeProbe.writable && uploadsReady && postgresReady && redisReady;

  if (diagnostics.warnings.length > 0) {
    const signature = diagnostics.warnings.join("|");
    if (loggedConfigWarningsSignature !== signature) {
      loggedConfigWarningsSignature = signature;
      logger.warn("health", "production_config_warnings", {
        warnings: diagnostics.warnings,
        integrations: diagnostics.integrations,
      });
    }
  }

  if (!isHealthy) {
    logger.warn("health", "health_degraded", {
      storeReadable,
      storeWritable: storeProbe.writable,
      uploadsReady,
      storageMode,
      postgresStatus: postgres.status,
      redisStatus: redis.status,
    });
  }

  return NextResponse.json(
    {
      status: isHealthy ? "ok" : "degraded",
      app: "ancu-realestate-web",
      version: "2026.12",
      timestamp: new Date().toISOString(),
      counts: {
        listings: listings.length,
        projects: projectCount,
        guides: guideCount,
      },
      diagnostics,
      checks: {
        store: {
          readable: storeReadable,
          writable: storeProbe.writable,
          backups: backupCount,
          ...(storeReadError ? { readError: storeReadError } : {}),
          ...(storeProbe.error ? { writeError: storeProbe.error } : {}),
        },
        uploads: {
          writable: uploadProbe.writable,
          storageMode,
          ...(uploadProbe.error ? { error: uploadProbe.error } : {}),
        },
        postgres,
        redis,
      },
    },
    { status: isHealthy ? 200 : 503 },
  );
}
