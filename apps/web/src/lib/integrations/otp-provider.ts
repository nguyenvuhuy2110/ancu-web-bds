import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { isDemoLoginEnabled } from "../auth";
import { logger } from "../logger";
import { mutateStore, type OtpChallengeRecord } from "../store";

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút
export const OTP_MAX_ATTEMPTS = 5;

export type OtpDeliveryProvider = "zalo-zns" | "esms" | "console";

export interface IssueOtpResult {
  ok: boolean;
  challengeId?: string;
  expiresAt?: number;
  provider?: OtpDeliveryProvider;
  delivered?: boolean;
  /** Chỉ trả về khi `isDemoLoginEnabled() === true` phục vụ hiển thị thử nghiệm */
  devCode?: string;
  error?: string;
}

export interface VerifyOtpResult {
  ok: boolean;
  reason?: "invalid_phone" | "invalid_code" | "not_found" | "expired" | "max_attempts" | "mismatch";
  remainingAttempts?: number;
  error?: string;
}

export function normalizeVietnamPhone(raw: string): string {
  const cleaned = raw.replace(/[\s.-]+/g, "").trim();
  if (cleaned.startsWith("+84")) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith("84") && cleaned.length >= 10 && cleaned.length <= 12) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function isValidVietnamPhone(phone: string): boolean {
  return /^0\d{8,10}$/.test(normalizeVietnamPhone(phone));
}

function toInternational84(normalizedPhone: string): string {
  return normalizedPhone.startsWith("0") ? `84${normalizedPhone.slice(1)}` : normalizedPhone;
}

function maskPhone(phone: string): string {
  if (phone.length < 7) return "***";
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

export function hashOtpCode(code: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

function safeHashEqual(hexA: string, hexB: string): boolean {
  if (hexA.length !== hexB.length) return false;
  try {
    const a = Buffer.from(hexA, "hex");
    const b = Buffer.from(hexB, "hex");
    if (a.length !== b.length || a.length === 0) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function getActiveOtpProvider(): OtpDeliveryProvider {
  if (process.env.ZALO_ZNS_TOKEN?.trim()) return "zalo-zns";
  if (process.env.ESMS_API_KEY?.trim() && process.env.ESMS_SECRET_KEY?.trim()) return "esms";
  return "console";
}

async function deliverViaZaloZns(
  phone: string,
  code: string,
  trackingId: string,
): Promise<{ delivered: boolean; error?: string }> {
  const token = process.env.ZALO_ZNS_TOKEN?.trim();
  if (!token) return { delivered: false, error: "ZALO_ZNS_TOKEN chưa được cấu hình." };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch("https://business.openapi.zalo.me/message/template", {
      method: "POST",
      headers: {
        access_token: token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone: toInternational84(phone),
        template_id: process.env.ZALO_ZNS_TEMPLATE_ID?.trim() || "ancu_otp_login",
        template_data: { otp: code },
        tracking_id: trackingId,
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as { error?: number; message?: string };
    if (!response.ok || (typeof data.error === "number" && data.error !== 0)) {
      return { delivered: false, error: data.message || `Zalo ZNS error (${response.status})` };
    }
    return { delivered: true };
  } catch (err) {
    return { delivered: false, error: err instanceof Error ? err.message : "Zalo ZNS network error" };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function deliverViaEsms(phone: string, code: string): Promise<{ delivered: boolean; error?: string }> {
  const apiKey = process.env.ESMS_API_KEY?.trim();
  const secretKey = process.env.ESMS_SECRET_KEY?.trim();
  if (!apiKey || !secretKey) {
    return { delivered: false, error: "ESMS_API_KEY / ESMS_SECRET_KEY chưa được cấu hình." };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(
      "https://rest.esms.vn/MainService.svc/json/SendMultipleMessage_V4_post_json/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ApiKey: apiKey,
          SecretKey: secretKey,
          Phone: phone,
          Content: `Ma OTP dang nhap AnCu cua ban la ${code}. Hieu luc trong 5 phut.`,
          SmsType: "2",
          Brandname: process.env.ESMS_BRANDNAME?.trim() || "AnCu",
        }),
        cache: "no-store",
        signal: controller.signal,
      },
    );

    const data = (await response.json().catch(() => ({}))) as {
      CodeResult?: string;
      ErrorMessage?: string;
    };
    if (!response.ok || data.CodeResult !== "100") {
      return { delivered: false, error: data.ErrorMessage || `eSMS error (${data.CodeResult ?? response.status})` };
    }
    return { delivered: true };
  } catch (err) {
    return { delivered: false, error: err instanceof Error ? err.message : "eSMS network error" };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Phát hành mã OTP 6 chữ số bằng CSPRNG (`crypto.randomInt`), băm SHA-256 kèm salt ngẫu nhiên,
 * lưu TTL 5 phút & tối đa 5 lần nhập sai trong `store.otpChallenges`, sau đó gửi qua Zalo ZNS / eSMS / console fallback.
 */
export async function issueOtpChallenge(rawPhone: string, now = Date.now()): Promise<IssueOtpResult> {
  const phone = normalizeVietnamPhone(rawPhone);
  if (!/^0\d{8,10}$/.test(phone)) {
    return {
      ok: false,
      error: "Số điện thoại Việt Nam cần bắt đầu bằng 0 và có 9–11 chữ số.",
    };
  }

  const provider = getActiveOtpProvider();
  const demoMode = isDemoLoginEnabled();

  if (provider === "console" && process.env.NODE_ENV === "production" && !demoMode) {
    logger.warn("otp-provider", "otp_provider_unconfigured_in_production", {
      provider: "console",
    });
    return {
      ok: false,
      provider: "console",
      delivered: false,
      error: "Hệ thống chưa cấu hình cổng gửi SMS OTP (Zalo ZNS / eSMS) cho môi trường Production.",
    };
  }

  const code = String(randomInt(100_000, 1_000_000));
  const salt = randomBytes(16).toString("hex");
  const codeHash = hashOtpCode(code, salt);
  const challengeId = `otp-${randomUUID()}`;
  const expiresAt = now + OTP_TTL_MS;

  const record: OtpChallengeRecord = {
    id: challengeId,
    phone,
    codeHash,
    salt,
    expiresAt,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    createdAt: new Date(now).toISOString(),
  };

  mutateStore((store) => {
    const existing = Array.isArray(store.otpChallenges) ? store.otpChallenges : [];
    const activeOthers = existing.filter((c) => c.expiresAt > now && c.phone !== phone);
    store.otpChallenges = [record, ...activeOthers].slice(0, 500);
  });

  if (provider === "zalo-zns") {
    const delivery = await deliverViaZaloZns(phone, code, challengeId);
    return {
      ok: true,
      challengeId,
      expiresAt,
      provider,
      delivered: delivery.delivered,
      ...(demoMode ? { devCode: code } : {}),
      ...(delivery.error ? { error: delivery.error } : {}),
    };
  }

  if (provider === "esms") {
    const delivery = await deliverViaEsms(phone, code);
    return {
      ok: true,
      challengeId,
      expiresAt,
      provider,
      delivered: delivery.delivered,
      ...(demoMode ? { devCode: code } : {}),
      ...(delivery.error ? { error: delivery.error } : {}),
    };
  }

  console.info(
    JSON.stringify({
      level: "info",
      module: "otp-provider",
      event: "otp.console_issued",
      challengeId,
      phone: maskPhone(phone),
      expiresAt: new Date(expiresAt).toISOString(),
      ...(demoMode ? { devCode: code } : {}),
      timestamp: new Date(now).toISOString(),
    }),
  );

  return {
    ok: true,
    challengeId,
    expiresAt,
    provider: "console",
    delivered: false,
    ...(demoMode ? { devCode: code } : {}),
  };
}

/**
 * Xác minh mã OTP 6 chữ số đã phát hành cho số điện thoại:
 * - Kiểm tra hạn 5 phút & giới hạn 5 lần nhập sai.
 * - So sánh mã băm SHA-256 bằng `timingSafeEqual`.
 * - Xóa challenge ngay sau khi xác minh thành công (chống phát lại / replay).
 */
export function verifyOtpChallenge(rawPhone: string, rawCode: string, now = Date.now()): VerifyOtpResult {
  const phone = normalizeVietnamPhone(rawPhone);
  if (!/^0\d{8,10}$/.test(phone)) {
    return {
      ok: false,
      reason: "invalid_phone",
      error: "Số điện thoại Việt Nam cần bắt đầu bằng 0 và có 9–11 chữ số.",
    };
  }

  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return {
      ok: false,
      reason: "invalid_code",
      error: "Mã OTP phải gồm đúng 6 chữ số.",
    };
  }

  return mutateStore<VerifyOtpResult>((store) => {
    const challenges = Array.isArray(store.otpChallenges) ? store.otpChallenges : [];
    const targetIdx = challenges.findIndex((c) => c.phone === phone);

    if (targetIdx === -1) {
      store.otpChallenges = challenges.filter((c) => c.expiresAt > now);
      return {
        ok: false,
        reason: "not_found",
        error: "Mã OTP chưa được gửi hoặc đã được sử dụng. Vui lòng yêu cầu gửi mã mới.",
      };
    }

    const target = challenges[targetIdx];

    if (target.expiresAt <= now) {
      store.otpChallenges = challenges.filter((c) => c.id !== target.id && c.expiresAt > now);
      return {
        ok: false,
        reason: "expired",
        error: "Mã OTP đã hết hạn sau 5 phút. Vui lòng yêu cầu gửi lại mã mới.",
      };
    }

    if (target.attempts >= target.maxAttempts) {
      store.otpChallenges = challenges.filter((c) => c.expiresAt > now);
      return {
        ok: false,
        reason: "max_attempts",
        remainingAttempts: 0,
        error: `Bạn đã nhập sai OTP quá ${target.maxAttempts} lần. Vui lòng yêu cầu mã OTP mới.`,
      };
    }

    const candidateHash = hashOtpCode(code, target.salt);
    if (safeHashEqual(candidateHash, target.codeHash)) {
      store.otpChallenges = challenges.filter((c) => c.id !== target.id && c.expiresAt > now);
      return { ok: true };
    }

    const nextAttempts = target.attempts + 1;
    const remainingAttempts = Math.max(0, target.maxAttempts - nextAttempts);
    const updated: OtpChallengeRecord = {
      ...target,
      attempts: nextAttempts,
    };
    store.otpChallenges = challenges
      .map((c) => (c.id === target.id ? updated : c))
      .filter((c) => c.expiresAt > now);

    if (remainingAttempts === 0) {
      return {
        ok: false,
        reason: "max_attempts",
        remainingAttempts: 0,
        error: `Bạn đã nhập sai OTP quá ${target.maxAttempts} lần. Vui lòng yêu cầu mã OTP mới.`,
      };
    }

    return {
      ok: false,
      reason: "mismatch",
      remainingAttempts,
      error: `Mã OTP không đúng. Bạn còn ${remainingAttempts} lần thử.`,
    };
  });
}
