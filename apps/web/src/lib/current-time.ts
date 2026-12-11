export const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

export interface CurrentDateParts {
  year: number;
  month: number;
  day: number;
  quarter: number;
  hour: number;
  minute: number;
}

export interface QuarterDescriptor {
  /** Machine-sortable key, e.g. "2026-Q4" */
  key: string;
  /** Full quarter label, e.g. "Q4/2026" */
  label: string;
  /** Short 2-digit year quarter label, e.g. "Q4/26" */
  shortLabel: string;
  year: number;
  quarter: number;
}

const vnPartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VIETNAM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parseEnvYear(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100) return null;
  return parsed;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Extracts calendar & clock components in `Asia/Ho_Chi_Minh` (UTC+7).
 * Always pass an explicit `now` when called inside dynamic routes/APIs/tests.
 */
export function getCurrentDateParts(now: Date = new Date()): CurrentDateParts {
  const safeDate = Number.isNaN(now.getTime()) ? new Date(0) : now;
  const parts = vnPartsFormatter.formatToParts(safeDate);
  const byType = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      byType.set(part.type, part.value);
    }
  }

  const year = Number(byType.get("year") ?? "2026");
  const month = Number(byType.get("month") ?? "1");
  const day = Number(byType.get("day") ?? "1");
  const rawHour = Number(byType.get("hour") ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(byType.get("minute") ?? "0");
  const quarter = Math.floor((Math.max(1, Math.min(12, month)) - 1) / 3) + 1;

  return { year, month, day, quarter, hour, minute };
}

export function formatQuarterLabel(year: number, quarter: number): string {
  return `Q${quarter}/${year}`;
}

export function formatQuarterShortLabel(year: number, quarter: number): string {
  return `Q${quarter}/${String(year).slice(-2)}`;
}

// Derived once at module initialization so static Server Components, `metadata`,
// `opengraph-image.tsx`, and `manifest.ts` can read `CURRENT_YEAR` & `CURRENT_QUARTER`
// without triggering Next.js 16.5 `cacheComponents: true` per-render `Date.now()` errors.
const MODULE_INIT_DATE_PARTS = getCurrentDateParts(new Date());

export const CURRENT_YEAR: number =
  parseEnvYear(process.env.NEXT_PUBLIC_APP_YEAR) ?? MODULE_INIT_DATE_PARTS.year;

export const CURRENT_QUARTER: number = MODULE_INIT_DATE_PARTS.quarter;

export const CURRENT_QUARTER_LABEL: string = formatQuarterLabel(CURRENT_YEAR, CURRENT_QUARTER);

export const CURRENT_QUARTER_SHORT: string = formatQuarterShortLabel(CURRENT_YEAR, CURRENT_QUARTER);

/**
 * Returns the active calendar year in `Asia/Ho_Chi_Minh`.
 * - When `now` is passed (dynamic routes after `connection()`, API routes, tests): live from `now`.
 * - On the client with no args: live browser clock (unless `NEXT_PUBLIC_APP_YEAR` overrides it).
 * - On the server with no args (static Server Components): safe module-level `CURRENT_YEAR`
 *   (or valid `NEXT_PUBLIC_APP_YEAR` override), avoiding `cacheComponents` prerender errors.
 */
export function getCurrentYear(now?: Date): number {
  if (now !== undefined) {
    return getCurrentDateParts(now).year;
  }
  const envYear = parseEnvYear(process.env.NEXT_PUBLIC_APP_YEAR);
  if (envYear !== null) {
    return envYear;
  }
  if (typeof window !== "undefined") {
    return getCurrentDateParts(new Date()).year;
  }
  return CURRENT_YEAR;
}

/**
 * Returns the active quarter descriptor in `Asia/Ho_Chi_Minh`.
 * Safe to call without arguments in static Server Components (`cacheComponents: true`).
 */
export function getCurrentQuarter(now?: Date): QuarterDescriptor {
  const year = now !== undefined ? getCurrentDateParts(now).year : getCurrentYear();
  const quarter =
    now !== undefined
      ? getCurrentDateParts(now).quarter
      : typeof window !== "undefined"
        ? getCurrentDateParts(new Date()).quarter
        : CURRENT_QUARTER;

  return {
    key: `${year}-Q${quarter}`,
    label: formatQuarterLabel(year, quarter),
    shortLabel: formatQuarterShortLabel(year, quarter),
    year,
    quarter,
  };
}

/**
 * Generates the exact trailing `count` actual quarters ending at the current real quarter
 * (e.g. for Q4/2026 with count=6: `Q3/25, Q4/25, Q1/26, Q2/26, Q3/26, Q4/26`).
 * Never emits synthetic future `*` forecast quarters.
 */
export function getTrailingQuarters(count = 6, now?: Date): QuarterDescriptor[] {
  const safeCount = Math.max(1, Math.min(24, Math.floor(count)));
  const current = getCurrentQuarter(now);
  const endAbsoluteQuarter = current.year * 4 + (current.quarter - 1);

  const quarters: QuarterDescriptor[] = [];
  for (let offset = safeCount - 1; offset >= 0; offset -= 1) {
    const absQ = endAbsoluteQuarter - offset;
    const year = Math.floor(absQ / 4);
    const quarter = ((absQ % 4) + 4) % 4 + 1;
    quarters.push({
      key: `${year}-Q${quarter}`,
      label: formatQuarterLabel(year, quarter),
      shortLabel: formatQuarterShortLabel(year, quarter),
      year,
      quarter,
    });
  }
  return quarters;
}

/**
 * Formats an ISO timestamp into `"HH:mm · DD/MM/YYYY"` in `Asia/Ho_Chi_Minh`.
 */
export function formatRealtimeClock(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day, hour, minute } = getCurrentDateParts(date);
  return `${pad2(hour)}:${pad2(minute)} · ${pad2(day)}/${pad2(month)}/${year}`;
}

/**
 * Formats an ISO timestamp into compact `"HH:mm"` in `Asia/Ho_Chi_Minh`.
 */
export function formatRealtimeTime(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const { hour, minute } = getCurrentDateParts(date);
  return `${pad2(hour)}:${pad2(minute)}`;
}
