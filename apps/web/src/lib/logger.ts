import { randomBytes } from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  module: string;
  event: string;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /(phone|cccd|token|secret|password|authorization|codehash|salt|apikey|api_key|privatekey|private_key)/i;

const REDACTED = "[REDACTED]";

export function redactSensitiveValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env.NODE_ENV !== "production" && value.stack ? { stack: value.stack } : {}),
    };
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (seen.has(value)) {
    return "[Circular]";
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveValue(item, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = REDACTED;
    } else {
      out[key] = redactSensitiveValue(entryValue, seen);
    }
  }
  return out;
}

function parseSentryStoreEndpoint(dsn: string): { endpoint: string; publicKey: string } | null {
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, "").split("/").pop();
    if (!publicKey || !projectId) return null;
    const basePath = parsed.pathname.replace(new RegExp(`/${projectId}/?$`), "");
    return {
      endpoint: `${parsed.protocol}//${parsed.host}${basePath}/api/${projectId}/store/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

function forwardToSentry(entry: StructuredLogEntry): void {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return;

  const target = parseSentryStoreEndpoint(dsn);
  if (!target) return;

  const payload = {
    event_id: randomBytes(16).toString("hex"),
    timestamp: entry.timestamp,
    platform: "node",
    level: "error",
    logger: entry.module,
    environment: process.env.NODE_ENV ?? "development",
    message: `${entry.module}:${entry.event}`,
    extra: entry.meta ?? {},
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    if (typeof timer.unref === "function") timer.unref();

    void fetch(target.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${target.publicKey}, sentry_client=ancu-logger/1.0`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .catch(() => {
        // Fail-silent: telemetry forwarding must never break application flow
      })
      .finally(() => {
        clearTimeout(timer);
      });
  } catch {
    // Ignore synchronous fetch/URL errors
  }
}

function emit(
  level: LogLevel,
  moduleName: string,
  event: string,
  meta?: Record<string, unknown>,
): StructuredLogEntry {
  const sanitizedMeta =
    meta && Object.keys(meta).length > 0
      ? (redactSensitiveValue(meta) as Record<string, unknown>)
      : undefined;

  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    module: moduleName,
    event,
    ...(sanitizedMeta ? { meta: sanitizedMeta } : {}),
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
    forwardToSentry(entry);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }

  return entry;
}

export const logger = {
  info(moduleName: string, event: string, meta?: Record<string, unknown>): StructuredLogEntry {
    return emit("info", moduleName, event, meta);
  },
  warn(moduleName: string, event: string, meta?: Record<string, unknown>): StructuredLogEntry {
    return emit("warn", moduleName, event, meta);
  },
  error(moduleName: string, event: string, meta?: Record<string, unknown>): StructuredLogEntry {
    return emit("error", moduleName, event, meta);
  },
};
