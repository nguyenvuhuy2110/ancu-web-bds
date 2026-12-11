"use server";

import { updateTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { checkActionRateLimit } from "./action-rate-limit";
import {
  DEMO_ACCOUNTS,
  encodeSession,
  getCurrentUser,
  isDemoLoginEnabled,
  SESSION_COOKIE,
  type DemoAccountKey,
  type SessionUser,
} from "./auth";
import { shouldUseSecureCookie } from "./authz";
import {
  getActiveOtpProvider,
  issueOtpChallenge,
  normalizeVietnamPhone,
  OTP_TTL_MS,
  verifyOtpChallenge,
  type OtpDeliveryProvider,
} from "./integrations/otp-provider";
import {
  appendAuditLog,
  mutateStore,
  pushNotification,
  readStore,
  type KycSubmissionRecord,
} from "./store";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7, // 7 ngày, khớp SESSION_TTL_MS
};

async function setSession(user: SessionUser) {
  const cookieStore = await cookies();
  let reqHeaders: Headers | null = null;
  try {
    reqHeaders = await headers();
  } catch {
    reqHeaders = null;
  }
  const freshUser: SessionUser = {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    verified: user.verified,
    passkeyEnabled: user.passkeyEnabled,
    company: user.company,
    licenseNo: user.licenseNo,
  };
  cookieStore.set(SESSION_COOKIE, encodeSession(freshUser), {
    ...COOKIE_OPTS,
    secure: shouldUseSecureCookie(reqHeaders),
  });
}

export async function requestOtpAction(rawPhone: string): Promise<{
  ok: boolean;
  provider?: OtpDeliveryProvider;
  delivered?: boolean;
  expiresInSec?: number;
  devCode?: string;
  error?: string;
}> {
  const rl = await checkActionRateLimit("otp-request", 3);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Bạn yêu cầu gửi mã OTP quá nhanh (tối đa 3 lần/phút). Vui lòng đợi ít phút.",
    };
  }

  const issued = await issueOtpChallenge(rawPhone);
  if (!issued.ok) {
    return {
      ok: false,
      provider: issued.provider,
      error: issued.error ?? "Không thể gửi mã OTP. Vui lòng kiểm tra lại số điện thoại.",
    };
  }

  const demoEnabled = isDemoLoginEnabled();
  return {
    ok: true,
    provider: issued.provider,
    delivered: issued.delivered,
    expiresInSec: Math.round(OTP_TTL_MS / 1000),
    ...(demoEnabled && issued.devCode ? { devCode: issued.devCode } : {}),
  };
}

export async function loginWithOtpAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const rl = await checkActionRateLimit("otp-login", 10);
  if (!rl.allowed) {
    return { ok: false, error: "Quá nhiều lần thử đăng nhập OTP. Vui lòng thử lại sau ít phút." };
  }

  const phone = normalizeVietnamPhone(String(formData.get("phone") ?? ""));
  const otp = String(formData.get("otp") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  if (!/^0\d{8,10}$/.test(phone)) {
    return { ok: false, error: "Số điện thoại Việt Nam cần bắt đầu bằng 0 và có 9–11 chữ số." };
  }

  const demoEnabled = isDemoLoginEnabled();
  const usedDemoBypass = demoEnabled && otp === "123456";

  if (!usedDemoBypass) {
    const verification = verifyOtpChallenge(phone, otp);
    if (!verification.ok) {
      if (verification.reason === "not_found" && demoEnabled) {
        return {
          ok: false,
          error: "Mã OTP không đúng. Vui lòng nhập mã OTP vừa nhận (hoặc mã 123456 trong bản demo).",
        };
      }
      if (verification.reason === "not_found" && !demoEnabled && getActiveOtpProvider() === "console") {
        return {
          ok: false,
          error:
            process.env.NODE_ENV === "production"
              ? "Hệ thống chưa cấu hình cổng gửi SMS OTP (Zalo ZNS / eSMS) cho môi trường Production."
              : "Chưa cấu hình cổng SMS OTP thực tế hoặc chưa có mã OTP hợp lệ. Vui lòng bấm Gửi mã OTP trước khi đăng nhập.",
        };
      }
      return {
        ok: false,
        error: verification.error ?? "Mã OTP không đúng hoặc đã hết hạn.",
      };
    }
  }

  const formatted = phone.replace(/(\d{4})(\d{3})(\d+)/, "$1 $2 $3");
  const userId = `usr-${phone.slice(-6)}`;

  const resolution = mutateStore<{
    locked: boolean;
    created: boolean;
    user: SessionUser;
  }>((store) => {
    const existing = store.users.find(
      (u) => u.id === userId || normalizeVietnamPhone(u.phone) === phone,
    );

    if (existing?.locked) {
      return {
        locked: true,
        created: false,
        user: {
          id: existing.id,
          name: existing.name,
          phone: existing.phone,
          role: existing.role,
          verified: existing.kycStatus === "verified",
        },
      };
    }

    let created = false;
    if (!existing) {
      store.users = [
        {
          id: userId,
          name: name || `Thành viên ${phone.slice(-4)}`,
          phone: formatted,
          role: "user",
          kycStatus: "none",
          locked: false,
          createdAt: new Date().toISOString(),
        },
        ...store.users,
      ];
      created = true;
    }

    const resolvedId = existing?.id ?? userId;
    const hasPasskey = (store.passkeys ?? []).some((pk) => pk.userId === resolvedId);

    return {
      locked: false,
      created,
      user: {
        id: resolvedId,
        name: name || existing?.name || `Thành viên ${phone.slice(-4)}`,
        phone: existing?.phone ?? formatted,
        role: existing?.role ?? "user",
        verified: existing?.kycStatus === "verified",
        passkeyEnabled: hasPasskey,
        company: existing?.company,
        licenseNo: existing?.licenseNo,
      },
    };
  });

  if (resolution.locked) {
    return { ok: false, error: "Tài khoản này đang bị tạm khoá. Vui lòng liên hệ bộ phận hỗ trợ." };
  }

  if (resolution.created) {
    updateTag("admin");
  }

  await setSession(resolution.user);
  updateTag("auth");
  return { ok: true };
}

export async function loginDemoAccountAction(kind: DemoAccountKey): Promise<{ ok: boolean; error?: string }> {
  if (!isDemoLoginEnabled()) {
    return { ok: false, error: "Đăng nhập Demo đã tắt trên môi trường Production." };
  }
  const user = DEMO_ACCOUNTS[kind];
  if (!user) return { ok: false, error: "Tài khoản demo không hợp lệ." };
  const store = readStore();
  const managed = store.users.find((u) => u.id === user.id);
  if (managed?.locked) {
    return { ok: false, error: "Tài khoản này đang bị tạm khoá bởi Quản trị viên." };
  }
  await setSession(user);
  updateTag("auth");
  return { ok: true };
}

export async function loginWithPasskeyDemoAction(): Promise<{ ok: boolean; error?: string }> {
  if (!isDemoLoginEnabled()) {
    return { ok: false, error: "Đăng nhập Demo đã tắt trên môi trường Production." };
  }
  await setSession({
    ...DEMO_ACCOUNTS.agent,
    passkeyEnabled: true,
  });
  updateTag("auth");
  return { ok: true };
}

export async function completeEkycAction(
  formData: FormData,
): Promise<{ ok: boolean; kycStatus?: "pending" | "verified"; submissionId?: string; error?: string }> {
  const current = await getCurrentUser();
  if (!current) return { ok: false, error: "Vui lòng đăng nhập trước." };

  const rl = await checkActionRateLimit("ekyc-submit", 5);
  if (!rl.allowed) {
    return { ok: false, error: "Bạn gửi yêu cầu xác thực quá nhanh. Vui lòng thử lại sau ít phút." };
  }

  const cccd = String(formData.get("cccd") ?? "").replace(/\s+/g, "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();
  if (!/^\d{12}$/.test(cccd)) {
    return { ok: false, error: "Số căn cước công dân (CCCD) gồm đúng 12 chữ số." };
  }

  const nextName = fullName || current.name;
  const cccdMasked = `${cccd.slice(0, 4)}****${cccd.slice(-4)}`;

  // Không tự duyệt eKYC ở phía client: chuyển hồ sơ sang trạng thái "pending" để Quản trị viên thẩm định tại /admin/moi-gioi.
  const outcome = mutateStore<{ kycStatus: "pending" | "verified"; submissionId?: string }>((store) => {
    const existingIdx = store.users.findIndex((u) => u.id === current.id);
    const existing = existingIdx >= 0 ? store.users[existingIdx] : undefined;
    const alreadyVerified = existing?.kycStatus === "verified";
    const nextStatus: "pending" | "verified" = alreadyVerified ? "verified" : "pending";

    if (existingIdx >= 0 && existing) {
      store.users[existingIdx] = {
        ...existing,
        name: nextName,
        kycStatus: nextStatus,
      };
    } else {
      store.users = [
        {
          id: current.id,
          name: nextName,
          phone: current.phone,
          role: current.role,
          kycStatus: nextStatus,
          locked: false,
          company: current.company,
          licenseNo: current.licenseNo,
          createdAt: new Date().toISOString(),
        },
        ...store.users,
      ];
    }

    if (alreadyVerified) {
      return { kycStatus: "verified" };
    }

    const submissionId = `kyc-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4)}`;
    const submission: KycSubmissionRecord = {
      id: submissionId,
      userId: current.id,
      userName: nextName,
      phone: current.phone,
      cccdMasked,
      company: current.company,
      licenseNo: current.licenseNo,
      status: "pending",
      note: "Hồ sơ eKYC CCCD gửi từ trang Đăng nhập — chờ Quản trị viên thẩm định.",
      submittedAt: new Date().toISOString(),
    };
    store.kycSubmissions = [submission, ...(store.kycSubmissions ?? [])];

    const adminIds = store.users.filter((u) => u.role === "admin").map((a) => a.id);
    for (const adminId of adminIds.length > 0 ? adminIds : ["usr-admin"]) {
      pushNotification(store, {
        userId: adminId,
        kind: "system",
        title: `Hồ sơ eKYC mới chờ duyệt (${submission.id})`,
        body: `${nextName} (${current.phone}) vừa gửi yêu cầu xác thực CCCD ${cccdMasked}.`,
        href: "/admin/moi-gioi",
      });
    }

    appendAuditLog(store, {
      actorId: current.id,
      actorName: nextName,
      actorRole: current.role,
      action: "kyc.submit",
      targetType: "kyc",
      targetId: submissionId,
      detail: `Gửi hồ sơ xác thực eKYC CCCD ${cccdMasked} chờ Quản trị viên duyệt tại /admin/moi-gioi`,
    });

    return { kycStatus: "pending", submissionId };
  });

  await setSession({
    ...current,
    name: nextName,
    verified: outcome.kycStatus === "verified",
  });
  updateTag("auth");
  updateTag("admin");
  return { ok: true, kycStatus: outcome.kycStatus, submissionId: outcome.submissionId };
}

export async function togglePasskeyAction(): Promise<{ ok: boolean; enabled: boolean }> {
  const current = await getCurrentUser();
  if (!current) return { ok: false, enabled: false };
  const enabled = !current.passkeyEnabled;
  await setSession({ ...current, passkeyEnabled: enabled });
  updateTag("auth");
  return { ok: true, enabled };
}

export async function logoutAction(): Promise<void> {
  const current = await getCurrentUser();
  if (current?.sid) {
    const sid = current.sid;
    mutateStore((store) => {
      if (!store.revokedSids.includes(sid)) {
        store.revokedSids = [sid, ...store.revokedSids].slice(0, 1000);
      }
    });
  }
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  updateTag("auth");
}

export async function logoutAllDevicesAction(): Promise<{ ok: boolean }> {
  const current = await getCurrentUser();
  if (current) {
    mutateStore((store) => {
      if (current.sid && !store.revokedSids.includes(current.sid)) {
        store.revokedSids = [current.sid, ...store.revokedSids].slice(0, 1000);
      }
      store.revokedBefore = {
        ...store.revokedBefore,
        [current.id]: Date.now(),
      };
      appendAuditLog(store, {
        actorId: current.id,
        actorName: current.name,
        actorRole: current.role,
        action: "auth.logout_all",
        targetType: "user",
        targetId: current.id,
        detail: "Thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị",
      });
    });
  }
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  updateTag("auth");
  return { ok: true };
}
