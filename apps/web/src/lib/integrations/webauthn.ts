import { randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { SessionUser } from "../auth";
import { appendAuditLog, mutateStore, readStore, type StoredPasskeyRecord } from "../store";
import { normalizeVietnamPhone } from "./otp-provider";

export const WEBAUTHN_RP_NAME = "AnCư PropTech";
export const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 phút
export const WEBAUTHN_REG_COOKIE = "ancu_webauthn_reg_cid";
export const WEBAUTHN_AUTH_COOKIE = "ancu_webauthn_auth_cid";

export function getRpId(requestUrl?: string): string {
  const configured = process.env.RP_ID?.trim();
  if (configured) return configured;
  if (requestUrl) {
    try {
      return new URL(requestUrl).hostname;
    } catch {
      // ignore invalid URL
    }
  }
  return "localhost";
}

export function getRpOrigin(requestUrl?: string): string | string[] {
  const configured = process.env.RP_ORIGIN?.trim();
  if (configured) {
    const origins = configured
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    return origins.length === 1 ? origins[0] : origins;
  }
  if (requestUrl) {
    try {
      return new URL(requestUrl).origin;
    } catch {
      // ignore invalid URL
    }
  }
  return "http://localhost:3000";
}

function pruneExpiredChallenges(
  challenges: Record<string, { challenge: string; userId?: string; expiresAt: number }> | undefined,
  now: number,
): Record<string, { challenge: string; userId?: string; expiresAt: number }> {
  const clean: Record<string, { challenge: string; userId?: string; expiresAt: number }> = {};
  if (!challenges) return clean;
  for (const [k, v] of Object.entries(challenges)) {
    if (v && typeof v.expiresAt === "number" && v.expiresAt > now) {
      clean[k] = v;
    }
  }
  return clean;
}

function toExactUint8Array(buf: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy;
}

export async function createPasskeyRegistrationOptions(
  user: SessionUser,
  requestUrl?: string,
  now = Date.now(),
): Promise<{ options: PublicKeyCredentialCreationOptionsJSON; challengeId: string }> {
  const store = readStore();
  const userPasskeys = (store.passkeys ?? []).filter((pk) => pk.userId === user.id);

  const options = await generateRegistrationOptions({
    rpName: WEBAUTHN_RP_NAME,
    rpID: getRpId(requestUrl),
    userName: user.phone || user.id,
    userID: toExactUint8Array(new TextEncoder().encode(user.id)),
    userDisplayName: user.name,
    attestationType: "none",
    excludeCredentials: userPasskeys.map((pk) => ({
      id: pk.id,
      transports: pk.transports,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });

  const challengeId = `reg-${randomUUID()}`;
  mutateStore((s) => {
    const pruned = pruneExpiredChallenges(s.webauthnChallenges, now);
    pruned[challengeId] = {
      challenge: options.challenge,
      userId: user.id,
      expiresAt: now + WEBAUTHN_CHALLENGE_TTL_MS,
    };
    s.webauthnChallenges = pruned;
  });

  return { options, challengeId };
}

export async function verifyPasskeyRegistration(params: {
  user: SessionUser;
  response: RegistrationResponseJSON;
  challengeId: string;
  deviceName?: string;
  requestUrl?: string;
  now?: number;
}): Promise<{ ok: boolean; passkey?: StoredPasskeyRecord; error?: string }> {
  const now = params.now ?? Date.now();
  const store = readStore();
  const entry = store.webauthnChallenges?.[params.challengeId];

  if (!entry || entry.userId !== params.user.id) {
    return { ok: false, error: "Phiên đăng ký Passkey không tồn tại hoặc không khớp tài khoản." };
  }
  if (entry.expiresAt <= now) {
    mutateStore((s) => {
      s.webauthnChallenges = pruneExpiredChallenges(s.webauthnChallenges, now);
    });
    return { ok: false, error: "Phiên đăng ký Passkey đã hết hạn (sau 5 phút). Vui lòng thử lại." };
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: params.response,
      expectedChallenge: entry.challenge,
      expectedOrigin: getRpOrigin(params.requestUrl),
      expectedRPID: getRpId(params.requestUrl),
      requireUserVerification: false,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không thể xác minh chứng thực Passkey.",
    };
  }

  if (!verification.verified || !verification.registrationInfo) {
    return { ok: false, error: "Xác minh đăng ký Passkey thất bại." };
  }

  const { credential } = verification.registrationInfo;
  const transports = credential.transports ?? params.response.response.transports;
  const record: StoredPasskeyRecord = {
    id: credential.id,
    userId: params.user.id,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: transports?.length ? [...transports] : undefined,
    deviceName: params.deviceName?.trim().slice(0, 80) || "Thiết bị Passkey",
    createdAt: new Date(now).toISOString(),
  };

  mutateStore((s) => {
    const pruned = pruneExpiredChallenges(s.webauthnChallenges, now);
    delete pruned[params.challengeId];
    s.webauthnChallenges = pruned;

    const existing = Array.isArray(s.passkeys) ? s.passkeys : [];
    s.passkeys = [record, ...existing.filter((pk) => pk.id !== record.id)];

    appendAuditLog(s, {
      actorId: params.user.id,
      actorName: params.user.name,
      actorRole: params.user.role,
      action: "auth.passkey_register",
      targetType: "passkey",
      targetId: record.id.slice(0, 24),
      detail: `Đăng ký khóa Passkey FIDO2 (${record.deviceName})`,
    });
  });

  return { ok: true, passkey: record };
}

export async function createPasskeyLoginOptions(params?: {
  phone?: string;
  requestUrl?: string;
  now?: number;
}): Promise<{ options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }> {
  const now = params?.now ?? Date.now();
  const store = readStore();
  let matchedUserId: string | undefined;

  if (params?.phone?.trim()) {
    const normalized = normalizeVietnamPhone(params.phone);
    const matchedUser = store.users.find((u) => normalizeVietnamPhone(u.phone) === normalized);
    matchedUserId = matchedUser?.id;
  }

  const candidatePasskeys = matchedUserId
    ? (store.passkeys ?? []).filter((pk) => pk.userId === matchedUserId)
    : [];

  const options = await generateAuthenticationOptions({
    rpID: getRpId(params?.requestUrl),
    userVerification: "preferred",
    ...(candidatePasskeys.length > 0
      ? {
          allowCredentials: candidatePasskeys.map((pk) => ({
            id: pk.id,
            transports: pk.transports,
          })),
        }
      : {}),
  });

  const challengeId = `auth-${randomUUID()}`;
  mutateStore((s) => {
    const pruned = pruneExpiredChallenges(s.webauthnChallenges, now);
    pruned[challengeId] = {
      challenge: options.challenge,
      userId: matchedUserId,
      expiresAt: now + WEBAUTHN_CHALLENGE_TTL_MS,
    };
    s.webauthnChallenges = pruned;
  });

  return { options, challengeId };
}

export async function verifyPasskeyLogin(params: {
  response: AuthenticationResponseJSON;
  challengeId: string;
  requestUrl?: string;
  now?: number;
}): Promise<{ ok: boolean; user?: SessionUser; error?: string }> {
  const now = params.now ?? Date.now();
  const store = readStore();
  const entry = store.webauthnChallenges?.[params.challengeId];

  if (!entry) {
    return { ok: false, error: "Phiên xác thực Passkey không tồn tại hoặc đã được sử dụng." };
  }
  if (entry.expiresAt <= now) {
    mutateStore((s) => {
      s.webauthnChallenges = pruneExpiredChallenges(s.webauthnChallenges, now);
    });
    return { ok: false, error: "Phiên xác thực Passkey đã hết hạn (sau 5 phút). Vui lòng thử lại." };
  }

  const passkey = (store.passkeys ?? []).find((pk) => pk.id === params.response.id);
  if (!passkey) {
    return { ok: false, error: "Khóa Passkey chưa được liên kết với tài khoản nào trên AnCư." };
  }
  if (entry.userId && passkey.userId !== entry.userId) {
    return { ok: false, error: "Khóa Passkey không khớp tài khoản yêu cầu." };
  }

  const managedUser = store.users.find((u) => u.id === passkey.userId);
  if (!managedUser) {
    return { ok: false, error: "Không tìm thấy tài khoản tương ứng với Passkey." };
  }
  if (managedUser.locked) {
    return { ok: false, error: "Tài khoản này đang bị tạm khoá. Vui lòng liên hệ bộ phận hỗ trợ." };
  }

  const publicKeyBytes = toExactUint8Array(Buffer.from(passkey.publicKey, "base64url"));

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: params.response,
      expectedChallenge: entry.challenge,
      expectedOrigin: getRpOrigin(params.requestUrl),
      expectedRPID: getRpId(params.requestUrl),
      requireUserVerification: false,
      credential: {
        id: passkey.id,
        publicKey: publicKeyBytes,
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Chữ ký Passkey không hợp lệ.",
    };
  }

  if (!verification.verified) {
    return { ok: false, error: "Xác thực Passkey thất bại." };
  }

  const newCounter = verification.authenticationInfo.newCounter;
  mutateStore((s) => {
    const pruned = pruneExpiredChallenges(s.webauthnChallenges, now);
    delete pruned[params.challengeId];
    s.webauthnChallenges = pruned;

    s.passkeys = (s.passkeys ?? []).map((pk) =>
      pk.id === passkey.id ? { ...pk, counter: newCounter } : pk,
    );

    appendAuditLog(s, {
      actorId: managedUser.id,
      actorName: managedUser.name,
      actorRole: managedUser.role,
      action: "auth.passkey_login",
      targetType: "user",
      targetId: managedUser.id,
      detail: `Đăng nhập FIDO2 Passkey thành công (${passkey.deviceName ?? "Passkey"})`,
    });
  });

  const sessionUser: SessionUser = {
    id: managedUser.id,
    name: managedUser.name,
    phone: managedUser.phone,
    role: managedUser.role,
    verified: managedUser.kycStatus === "verified",
    passkeyEnabled: true,
    company: managedUser.company,
    licenseNo: managedUser.licenseNo,
  };

  return { ok: true, user: sessionUser };
}
