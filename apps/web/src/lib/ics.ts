export interface ViewingIcsInput {
  uid: string;
  title: string;
  location?: string;
  dateIso: string;
  startHour?: number;
  durationMinutes?: number;
  description?: string;
  organizerName?: string;
}

const TIMEZONE = "Asia/Ho_Chi_Minh";

function pad2(value: number): string {
  return String(Math.trunc(value)).padStart(2, "0");
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function escapeIcsParam(raw: string): string {
  return raw.replace(/[\r\n"]+/g, " ").trim();
}

function sanitizeUid(raw: string): string {
  const cleaned = raw.replace(/[\r\n\s]+/g, "-").replace(/[^a-zA-Z0-9@._-]/g, "");
  const base = cleaned || "ancu-viewing";
  return base.includes("@") ? base : `${base}@ancu.vn`;
}

function parseIsoDateParts(dateIso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }
  const fallback = new Date();
  return {
    year: fallback.getUTCFullYear(),
    month: fallback.getUTCMonth() + 1,
    day: fallback.getUTCDate(),
  };
}

function formatLocalDateTime(year: number, month: number, day: number, totalMinutes: number): string {
  const date = new Date(Date.UTC(year, month - 1, day, 0, totalMinutes, 0));
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
    "T",
    pad2(date.getUTCHours()),
    pad2(date.getUTCMinutes()),
    pad2(date.getUTCSeconds()),
  ].join("");
}

function formatUtcStamp(date: Date): string {
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
    "T",
    pad2(date.getUTCHours()),
    pad2(date.getUTCMinutes()),
    pad2(date.getUTCSeconds()),
    "Z",
  ].join("");
}

/**
 * Tạo nội dung tệp lịch chuẩn RFC 5545 (.ics) tương thích Google Calendar, Apple Calendar & Outlook.
 * Mặc định lịch hẹn diễn ra lúc 10:00–11:00 theo múi giờ Việt Nam (Asia/Ho_Chi_Minh).
 */
export function buildViewingIcs(input: ViewingIcsInput): string {
  const { year, month, day } = parseIsoDateParts(input.dateIso);
  const startHour =
    typeof input.startHour === "number" && Number.isFinite(input.startHour)
      ? Math.min(23, Math.max(0, input.startHour))
      : 10;
  const durationMinutes =
    typeof input.durationMinutes === "number" && Number.isFinite(input.durationMinutes) && input.durationMinutes > 0
      ? Math.round(input.durationMinutes)
      : 60;

  const startTotalMinutes = Math.round(startHour * 60);
  const endTotalMinutes = startTotalMinutes + durationMinutes;

  const dtStart = formatLocalDateTime(year, month, day, startTotalMinutes);
  const dtEnd = formatLocalDateTime(year, month, day, endTotalMinutes);
  const dtStamp = formatUtcStamp(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AnCu Real Estate//Viewing Calendar 1.0//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-TIMEZONE:${TIMEZONE}`,
    "BEGIN:VTIMEZONE",
    `TZID:${TIMEZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:ICT",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${sanitizeUid(input.uid)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=${TIMEZONE}:${dtStart}`,
    `DTEND;TZID=${TIMEZONE}:${dtEnd}`,
    `SUMMARY:${escapeIcsText(input.title.trim() || "Lịch hẹn xem nhà AnCư")}`,
  ];

  const location = input.location?.trim();
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }

  const description = input.description?.trim();
  if (description) {
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  }

  const organizerName = input.organizerName?.trim();
  if (organizerName) {
    lines.push(`ORGANIZER;CN="${escapeIcsParam(organizerName)}":mailto:lichhen@ancu.vn`);
  }

  lines.push("STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR");

  return `${lines.join("\r\n")}\r\n`;
}

export function buildIcsFilename(prefix: string, dateIso: string): string {
  const safePrefix = prefix
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const safeDate = dateIso.replace(/[^0-9-]/g, "").slice(0, 10) || "schedule";
  return `${safePrefix || "ancu-viewing"}-${safeDate}.ics`;
}
