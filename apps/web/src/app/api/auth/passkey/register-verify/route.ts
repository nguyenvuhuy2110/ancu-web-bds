import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { encodeSession, getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { shouldUseSecureCookie } from "@/lib/authz";
import { verifyPasskeyRegistration, WEBAUTHN_REG_COOKIE } from "@/lib/integrations/webauthn";

interface RegisterVerifyBody {
  response?: RegistrationResponseJSON;
  challengeId?: string;
  deviceName?: string;
}

function safeUpdateTag(tag: string) {
  try {
    updateTag(tag);
  } catch {
    // Cho phép chạy trực tiếp Route Handler trong môi trường unit test ngoài Next cache
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Vui lòng đăng nhập trước khi xác minh đăng ký Passkey." },
      { status: 401 },
    );
  }

  let body: RegisterVerifyBody & Partial<RegistrationResponseJSON>;
  try {
    body = (await request.json()) as RegisterVerifyBody & Partial<RegistrationResponseJSON>;
  } catch {
    return NextResponse.json({ ok: false, error: "Dữ liệu JSON không hợp lệ." }, { status: 400 });
  }

  const attestationResponse = body.response ?? (body.id && body.rawId ? (body as RegistrationResponseJSON) : undefined);
  if (!attestationResponse) {
    return NextResponse.json({ ok: false, error: "Thiếu dữ liệu chứng thực WebAuthn." }, { status: 400 });
  }

  let challengeId = body.challengeId?.trim();
  if (!challengeId) {
    try {
      const cookieStore = await cookies();
      challengeId = cookieStore.get(WEBAUTHN_REG_COOKIE)?.value;
    } catch {
      // ignore outside Next request context
    }
  }

  if (!challengeId) {
    return NextResponse.json(
      { ok: false, error: "Thiếu mã phiên đăng ký Passkey (challengeId)." },
      { status: 400 },
    );
  }

  const result = await verifyPasskeyRegistration({
    user,
    response: attestationResponse,
    challengeId,
    deviceName: body.deviceName,
    requestUrl: request.url,
  });

  if (!result.ok || !result.passkey) {
    return NextResponse.json(
      { ok: false, verified: false, error: result.error ?? "Đăng ký Passkey thất bại." },
      { status: 400 },
    );
  }

  safeUpdateTag("auth");
  safeUpdateTag("admin");

  const response = NextResponse.json(
    {
      ok: true,
      verified: true,
      passkey: {
        id: result.passkey.id,
        deviceName: result.passkey.deviceName,
        createdAt: result.passkey.createdAt,
      },
    },
    { status: 200 },
  );

  response.cookies.set(
    SESSION_COOKIE,
    encodeSession({
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      verified: user.verified,
      passkeyEnabled: true,
      company: user.company,
      licenseNo: user.licenseNo,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request.headers, request.url),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    },
  );
  response.cookies.delete(WEBAUTHN_REG_COOKIE);

  return response;
}
