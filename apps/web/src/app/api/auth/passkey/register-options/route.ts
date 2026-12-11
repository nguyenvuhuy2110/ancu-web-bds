import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { shouldUseSecureCookie } from "@/lib/authz";
import { createPasskeyRegistrationOptions, WEBAUTHN_REG_COOKIE } from "@/lib/integrations/webauthn";

export async function POST(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Vui lòng đăng nhập trước khi đăng ký Passkey." },
      { status: 401 },
    );
  }

  try {
    const { options, challengeId } = await createPasskeyRegistrationOptions(user, request.url);
    const response = NextResponse.json({ ok: true, options, challengeId }, { status: 200 });
    response.cookies.set(WEBAUTHN_REG_COOKIE, challengeId, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request.headers, request.url),
      path: "/",
      maxAge: 60 * 5,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Không thể khởi tạo phiên đăng ký Passkey." },
      { status: 500 },
    );
  }
}
