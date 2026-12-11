import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { readStore } from "./store";

export type UserRole = "user" | "agent" | "moderator" | "admin";

export type DemoAccountKey = "buyer" | "agent" | "moderator" | "admin";

export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  verified: boolean;
  passkeyEnabled?: boolean;
  company?: string;
  licenseNo?: string;
  /** Thời điểm phát hành phiên (epoch ms) */
  iat?: number;
  /** Thời điểm hết hạn phiên (epoch ms) */
  exp?: number;
  /** Mã định danh phiên duy nhất dùng để thu hồi */
  sid?: string;
}

export const SESSION_COOKIE = "ancu_session";

/** Thời hạn mặc định của phiên đăng nhập: 7 ngày */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const DEV_FALLBACK_SECRET = "ancu-dev-session-secret-2026-vietnam-proptech";

export function isDemoLoginEnabled(): boolean {
  const raw = process.env.ENABLE_DEMO_LOGIN?.trim().toLowerCase();
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function getAuthSecret(): string {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("CRITICAL: AUTH_SECRET (>= 16 chars) must be set in production.");
  }
  return DEV_FALLBACK_SECRET;
}

const VALID_ROLES = new Set<UserRole>(["user", "agent", "moderator", "admin"]);

export const DEMO_ACCOUNTS: Record<DemoAccountKey, SessionUser> = {
  buyer: {
    id: "usr-buyer",
    name: "Trần Gia Huy",
    phone: "0909 123 456",
    role: "user",
    verified: false,
    passkeyEnabled: false,
  },
  agent: {
    id: "ag-minh",
    name: "Nguyễn Hoàng Minh",
    phone: "0903 456 789",
    role: "agent",
    verified: true,
    passkeyEnabled: true,
    company: "AnCư Realty",
    licenseNo: "CCHN-79-2026-01234",
  },
  moderator: {
    id: "usr-mod",
    name: "Lê Minh Quân – Kiểm duyệt viên",
    phone: "0900 000 002",
    role: "moderator",
    verified: true,
    passkeyEnabled: true,
    company: "AnCư Platform",
  },
  admin: {
    id: "usr-admin",
    name: "Quản trị viên AnCư",
    phone: "0900 000 001",
    role: "admin",
    verified: true,
    passkeyEnabled: true,
    company: "AnCư Platform",
  },
};

export const ROLE_LABEL: Record<UserRole, string> = {
  user: "Khách hàng",
  agent: "Môi giới xác thực",
  moderator: "Kiểm duyệt viên",
  admin: "Quản trị viên",
};

function sign(payloadB64: string): string {
  return createHmac("sha256", getAuthSecret()).update(payloadB64).digest("base64url");
}

export function encodeSession(user: SessionUser): string {
  const now = Date.now();
  const iat = typeof user.iat === "number" ? user.iat : now;
  const exp = typeof user.exp === "number" ? user.exp : iat + SESSION_TTL_MS;
  const sid = user.sid || randomUUID();
  const payloadObj: SessionUser = {
    ...user,
    iat,
    exp,
    sid,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf-8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as SessionUser;
    if (!parsed?.id || !parsed?.name || !parsed?.role || !VALID_ROLES.has(parsed.role)) {
      return null;
    }
    if (typeof parsed.exp === "number" && parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  // Next.js 16.5 partialPrefetching resolves cookies() during runtime prerender;
  // signal request-time IO before decodeSession() checks exp against Date.now().
  if (typeof io === "function") {
    await io();
  }
  const user = decodeSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!user) return null;

  const store = readStore();
  if (user.sid && store.revokedSids.includes(user.sid)) {
    return null;
  }
  const revokedBefore = store.revokedBefore?.[user.id];
  if (typeof revokedBefore === "number" && (typeof user.iat !== "number" || user.iat < revokedBefore)) {
    return null;
  }
  const managed = store.users.find((u) => u.id === user.id);
  if (managed?.locked) {
    return null;
  }
  if (managed && managed.role !== user.role) {
    return { ...user, role: managed.role };
  }
  return user;
}
