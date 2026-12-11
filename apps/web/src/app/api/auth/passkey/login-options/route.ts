import { NextResponse } from "next/server";
import { shouldUseSecureCookie } from "@/lib/authz";
import { extractClientIp } from "@/lib/client-ip";
import { createPasskeyLoginOptions, WEBAUTHN_AUTH_COOKIE } from "@/lib/integrations/webauthn";
import { createDistributedRateLimiter } from "@/lib/redis-rate-limit";

interface LoginOptionsBody {
  phone?: string;
}

const passkeyLoginOptionsLimiter = createDistributedRateLimiter("api:passkey-login-options", 10, 60_000);

export async function POST(request: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(request.headers, "direct-local");
  const rl = await passkeyLoginOptionsLimiter.check(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { ok: false, error: "Bạn yêu cầu xác thực Passkey quá nhanh. Vui lòng thử lại sau ít phút." },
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
  let body: LoginOptionsBody = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as LoginOptionsBody;
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Dữ liệu JSON không hợp lệ." }, { status: 400 });
  }

  try {
    const { options, challengeId } = await createPasskeyLoginOptions({
      phone: body.phone,
      requestUrl: request.url,
    });

    const response = NextResponse.json({ ok: true, options, challengeId }, { status: 200 });
    response.cookies.set(WEBAUTHN_AUTH_COOKIE, challengeId, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request.headers, request.url),
      path: "/",
      maxAge: 60 * 5,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Không thể khởi tạo phiên đăng nhập Passkey." },
      { status: 500 },
    );
  }
}
