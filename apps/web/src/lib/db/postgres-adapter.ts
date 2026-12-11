import { logger } from "../logger";
import type { StoreData } from "../store";

export interface PgQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount?: number | null;
}

export interface PgClientLike {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<PgQueryResult<Row>>;
  release(): void;
}

export interface PgPoolLike {
  connect(): Promise<PgClientLike>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<PgQueryResult<Row>>;
  end(): Promise<void>;
}

interface PgPoolConstructor {
  new (config: {
    connectionString: string;
    max?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
  }): PgPoolLike;
}

interface PgModuleLike {
  Pool?: PgPoolConstructor;
  default?: { Pool?: PgPoolConstructor };
}

export interface PostgresHealthResult {
  configured: boolean;
  status: "disabled" | "ok" | "driver_missing" | "error";
  latencyMs?: number;
  error?: string;
}

const KV_TABLE_DDL = `
  CREATE TABLE IF NOT EXISTS ancu_kv_store (
    id TEXT PRIMARY KEY,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

let cachedPool: PgPoolLike | null = null;
let cachedConnectionString: string | null = null;
let schemaInitialized = false;

export function isPostgresConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

async function loadPgPoolConstructor(): Promise<PgPoolConstructor | null> {
  try {
    // Dynamic specifier keeps `pg` strictly optional so builds succeed without `pg` installed.
    const moduleName = ["p", "g"].join("");
    const mod = (await import(
      /* webpackIgnore: true */ /* turbopackIgnore: true */ moduleName
    )) as PgModuleLike;
    const PoolCtor = mod.Pool ?? mod.default?.Pool;
    return typeof PoolCtor === "function" ? PoolCtor : null;
  } catch {
    return null;
  }
}

export async function getPostgresPool(): Promise<PgPoolLike | null> {
  if (!isPostgresConfigured()) return null;
  const connectionString = process.env.DATABASE_URL!.trim();

  if (cachedPool && cachedConnectionString === connectionString) {
    return cachedPool;
  }

  if (cachedPool) {
    await cachedPool.end().catch(() => {});
    cachedPool = null;
    cachedConnectionString = null;
    schemaInitialized = false;
  }

  const PoolCtor = await loadPgPoolConstructor();
  if (!PoolCtor) {
    logger.warn("postgres-adapter", "pg_driver_missing", {
      message: "DATABASE_URL is set but optional 'pg' package is not installed",
    });
    return null;
  }

  cachedPool = new PoolCtor({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  cachedConnectionString = connectionString;
  return cachedPool;
}

async function ensureKvTable(client: PgClientLike): Promise<void> {
  if (schemaInitialized) return;
  await client.query(KV_TABLE_DDL);
  schemaInitialized = true;
}

export async function withPostgresTransaction<T>(
  work: (client: PgClientLike) => Promise<T>,
): Promise<T> {
  const pool = await getPostgresPool();
  if (!pool) {
    throw new Error("PostgreSQL adapter is not configured or 'pg' driver is unavailable.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * ACID row-level locked read-modify-write against PostgreSQL using
 * `SELECT state FROM ancu_kv_store WHERE id = 'main' FOR UPDATE`.
 */
export async function mutatePostgresStore<T>(
  updater: (store: StoreData) => T | Promise<T>,
  createFallbackStore: () => StoreData,
): Promise<T> {
  return withPostgresTransaction(async (client) => {
    await ensureKvTable(client);

    const defaults = createFallbackStore();
    await client.query(
      `INSERT INTO ancu_kv_store (id, state) VALUES ('main', $1::jsonb) ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(defaults)],
    );

    const locked = await client.query<{ state: Partial<StoreData> | string }>(
      `SELECT state FROM ancu_kv_store WHERE id = 'main' FOR UPDATE`,
    );

    const rawState = locked.rows[0]?.state;
    const parsed: Partial<StoreData> =
      typeof rawState === "string"
        ? (JSON.parse(rawState) as Partial<StoreData>)
        : rawState && typeof rawState === "object"
          ? rawState
          : {};

    const merged: StoreData = {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
        bannedKeywords: parsed.settings?.bannedKeywords ?? defaults.settings.bannedKeywords,
      },
    };

    const result = await updater(merged);

    await client.query(
      `UPDATE ancu_kv_store SET state = $1::jsonb, updated_at = NOW() WHERE id = 'main'`,
      [JSON.stringify(merged)],
    );

    return result;
  });
}

export async function readPostgresStore(
  createFallbackStore: () => StoreData,
): Promise<StoreData | null> {
  const pool = await getPostgresPool();
  if (!pool) return null;

  const client = await pool.connect();
  try {
    await ensureKvTable(client);
    const res = await client.query<{ state: Partial<StoreData> | string }>(
      `SELECT state FROM ancu_kv_store WHERE id = 'main'`,
    );
    const defaults = createFallbackStore();
    const rawState = res.rows[0]?.state;
    if (!rawState) return defaults;
    const parsed: Partial<StoreData> =
      typeof rawState === "string"
        ? (JSON.parse(rawState) as Partial<StoreData>)
        : rawState;
    return {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
        bannedKeywords: parsed.settings?.bannedKeywords ?? defaults.settings.bannedKeywords,
      },
    };
  } finally {
    client.release();
  }
}

export async function checkPostgresHealth(): Promise<PostgresHealthResult> {
  if (!isPostgresConfigured()) {
    return { configured: false, status: "disabled" };
  }

  const start = Date.now();
  try {
    const pool = await getPostgresPool();
    if (!pool) {
      return {
        configured: true,
        status: "driver_missing",
        latencyMs: Date.now() - start,
        error: "Optional 'pg' driver is not installed",
      };
    }

    await pool.query("SELECT 1 AS ok");
    return {
      configured: true,
      status: "ok",
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    logger.error("postgres-adapter", "health_check_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      configured: true,
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "PostgreSQL connection failed",
    };
  }
}

export async function closePostgresPool(): Promise<void> {
  if (!cachedPool) return;
  const pool = cachedPool;
  cachedPool = null;
  cachedConnectionString = null;
  schemaInitialized = false;
  await pool.end().catch(() => {});
}
