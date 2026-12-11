import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser, type UserRole } from "./auth";
import { isTrustedProxyEnabled, type HeadersLike } from "./client-ip";
import { sanitizeNextPath } from "./safe-redirect";

export { sanitizeNextPath };

export type PermissionAction =
  | "admin:access"
  | "admin:users"
  | "admin:settings"
  | "admin:orders"
  | "admin:cms"
  | "admin:moderate"
  | "crm:access"
  | "listing:edit"
  | "listing:moderate"
  | "listing:vip"
  | "report:resolve"
  | "lead:manage";

const ROLE_ONLY_PERMISSIONS: Partial<Record<PermissionAction, readonly UserRole[]>> = {
  "admin:access": ["moderator", "admin"],
  "admin:users": ["admin"],
  "admin:settings": ["admin"],
  "admin:orders": ["admin"],
  "admin:cms": ["moderator", "admin"],
  "admin:moderate": ["moderator", "admin"],
  "crm:access": ["agent", "admin"],
  "listing:moderate": ["moderator", "admin"],
  "listing:vip": ["admin"],
  "report:resolve": ["moderator", "admin"],
};

/**
 * Ma trận phân quyền thuần (RBAC + kiểm tra quyền sở hữu tài nguyên).
 */
export function can(user: SessionUser | null, action: PermissionAction, ownerId?: string): boolean {
  if (!user) return false;

  if (action === "listing:edit") {
    if (user.role === "admin") return true;
    return ownerId !== undefined && user.id === ownerId;
  }

  if (action === "lead:manage") {
    if (user.role === "admin") return true;
    if (user.role !== "agent") return false;
    return ownerId === undefined || user.id === ownerId;
  }

  const allowedRoles = ROLE_ONLY_PERMISSIONS[action];
  return allowedRoles ? allowedRoles.includes(user.role) : false;
}

/**
 * Xác định cờ `Secure` cho cookie phiên & WebAuthn an toàn phía sau reverse proxy TLS.
 * - `COOKIE_SECURE=1|true` -> luôn `true`; `COOKIE_SECURE=0|false` -> luôn `false`.
 * - URL yêu cầu bắt đầu bằng `https://` -> `true`.
 * - `x-forwarded-proto: https` (khi `TRUST_PROXY=1|true`) -> `true`.
 * - `NEXT_PUBLIC_SITE_URL` bắt đầu bằng `https://` -> `true`.
 * - Mặc định `false` (giữ tương thích HTTP cục bộ `localhost:3000` / `127.0.0.1:3100`).
 */
export function shouldUseSecureCookie(
  reqHeaders?: HeadersLike | null,
  requestUrl?: string,
): boolean {
  const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "1" || explicit === "true") return true;
  if (explicit === "0" || explicit === "false") return false;

  if (requestUrl?.trim().toLowerCase().startsWith("https://")) {
    return true;
  }

  if (isTrustedProxyEnabled() && reqHeaders) {
    const forwardedProto = reqHeaders
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto === "https") {
      return true;
    }
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().toLowerCase();
  if (siteUrl?.startsWith("https://")) {
    return true;
  }

  return false;
}

function buildLoginRedirectUrl(nextPath?: string): string {
  const safe = sanitizeNextPath(nextPath);
  return safe ? `/dang-nhap?next=${encodeURIComponent(safe)}` : "/dang-nhap";
}

export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(buildLoginRedirectUrl(nextPath));
  }
  return user;
}

export async function requireRole(roles: UserRole[], nextPath?: string): Promise<SessionUser> {
  const user = await requireUser(nextPath);
  if (!roles.includes(user.role)) {
    redirect("/forbidden");
  }
  return user;
}

export async function assertUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function assertRole(roles: UserRole[]): Promise<SessionUser> {
  const user = await assertUser();
  if (!roles.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  return user;
}
