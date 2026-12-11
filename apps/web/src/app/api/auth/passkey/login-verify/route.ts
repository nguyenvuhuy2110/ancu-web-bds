import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { encodeSession, SESSION_COOKIE } from "@/lib/auth";
import { shouldUseSecureCookie } from "@/lib/authz";
import { extractClientIp } from "@/lib/client-ip";
import { verifyPasskeyLogin, WEBAUTHN_AUTH_COOKIE } from "@/lib/integrations/webauthn";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";

interface LoginVerifyBody {
  response?: AuthenticationResponseJSON;
  challengeId?: string;
}

const passkeyLoginVerifyLimiter = createDistributedRateLimiter("api:passkey-login-verify", 10, 60_000);

function safeUpdateTag(tag: string) {
  try {
    updateTag(tag);
  } catch {
    // Cho phép gọi trực tiếp Route Handler trong môi trường unit test
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers, "direct-local");
  const rl = await passkeyLoginVerifyLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { ok: false, error: "Quá nhiều lần xác minh Passkey. Vui lòng thử lại sau ít phút." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(rl.limit),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  let body: LoginVerifyBody & Partial<AuthenticationResponseJSON>;
  try {
    body = (await request.json()) as LoginVerifyBody & Partial<AuthenticationResponseJSON>;
  } catch {
    return NextResponse.json({ ok: false, error: "Dữ liệu JSON không hợp lệ." }, { status: 400 });
  }

  const assertionResponse = body.response ?? (body.id && body.rawId ? (body as AuthenticationResponseJSON) : undefined);
  if (!assertionResponse) {
    return NextResponse.json({ ok: false, error: "Thiếu dữ liệu chữ ký Passkey." }, { status: 400 });
  }

  let challengeId = body.challengeId?.trim();
  if (!challengeId) {
    try {
      const cookieStore = await cookies();
      challengeId = cookieStore.get(WEBAUTHN_AUTH_COOKIE)?.value;
    } catch {
      // ignore outside Next request context
    }
  }

  if (!challengeId) {
    return NextResponse.json(
      { ok: false, error: "Thiếu mã phiên xác thực Passkey (challengeId)." },
      { status: 400 },
    );
  }

  const result = await verifyPasskeyLogin({
    response: assertionResponse,
    challengeId,
    requestUrl: request.url,
  });

  if (!result.ok || !result.user) {
    return NextResponse.json(
      { ok: false, verified: false, error: result.error ?? "Xác thực Passkey thất bại." },
      { status: 401 },
    );
  }

  safeUpdateTag("auth");
  safeUpdateTag("admin");

  const response = NextResponse.json(
    {
      ok: true,
      verified: true,
      user: {
        id: result.user.id,
        name: result.user.name,
        role: result.user.role,
      },
    },
    { status: 200 },
  );

  response.cookies.set(SESSION_COOKIE, encodeSession(result.user), {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request.headers, request.url),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  response.cookies.delete(WEBAUTHN_AUTH_COOKIE);

  return response;
}
