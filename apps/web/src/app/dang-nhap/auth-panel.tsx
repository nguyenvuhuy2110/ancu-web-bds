"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { DemoAccountKey, SessionUser } from "@/lib/auth";
import {
  completeEkycAction,
  loginDemoAccountAction,
  loginWithOtpAction,
  loginWithPasskeyDemoAction,
  logoutAction,
  logoutAllDevicesAction,
  requestOtpAction,
  togglePasskeyAction,
} from "@/lib/auth-actions";
import { cn } from "@/lib/utils";
import { sanitizeNextPath } from "@/lib/safe-redirect";

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  user: "Khách hàng",
  agent: "Môi giới xác thực",
  moderator: "Kiểm duyệt viên",
  admin: "Quản trị viên sàn",
};

const noopSubscribe = () => () => {};
const hasWebAuthn = () => typeof window !== "undefined" && "PublicKeyCredential" in window;
const getClientHydrated = () => true;
const getServerHydrated = () => false;

const authInputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-ring";

interface OtpStatusInfo {
  provider?: "zalo-zns" | "esms" | "console";
  delivered?: boolean;
  expiresInSec?: number;
  devCode?: string;
}

export function AuthPanel({
  user,
  nextPath,
  demoEnabled = false,
}: {
  user: SessionUser | null;
  nextPath?: string | null;
  demoEnabled?: boolean;
}) {
  const safeNext = sanitizeNextPath(nextPath);
  if (user) return <ProfileView user={user} nextPath={safeNext} />;
  return <LoginView nextPath={safeNext} demoEnabled={demoEnabled} />;
}

function LoginView({ nextPath, demoEnabled }: { nextPath: string | null; demoEnabled: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<"otp" | "passkey" | "demo">("otp");
  const activeTab = !demoEnabled && tab === "demo" ? "otp" : tab;
  const [otpSent, setOtpSent] = useState(false);
  const [otpInfo, setOtpInfo] = useState<OtpStatusInfo | null>(null);
  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [passkeyPhone, setPasskeyPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const webAuthnSupported = useSyncExternalStore(noopSubscribe, hasWebAuthn, () => false);
  const hydrated = useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);

  function completeRedirect() {
    if (nextPath) {
      router.push(nextPath);
    }
    router.refresh();
  }

  function handleSendOtp() {
    setError(null);
    const cleaned = phone.replace(/[\s.-]+/g, "").trim();
    if (!/^(0|\+84)\d{8,10}$/.test(cleaned)) {
      setError("Vui lòng nhập số điện thoại Việt Nam hợp lệ (VD: 0909123456).");
      return;
    }
    startTransition(async () => {
      const res = await requestOtpAction(phone);
      if (!res.ok) {
        setError(res.error ?? "Không thể gửi mã OTP.");
        return;
      }
      setOtpSent(true);
      setOtpInfo({
        provider: res.provider,
        delivered: res.delivered,
        expiresInSec: res.expiresInSec,
        devCode: res.devCode,
      });
      if (demoEnabled && res.devCode) {
        setOtpCode(res.devCode);
      }
    });
  }

  function handleRealPasskeyLogin() {
    setError(null);
    if (!webAuthnSupported) {
      setError("Trình duyệt hoặc thiết bị này chưa hỗ trợ chuẩn WebAuthn / Passkey.");
      return;
    }
    startTransition(async () => {
      try {
        const optRes = await fetch("/api/auth/passkey/login-options", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: passkeyPhone.trim() || undefined }),
        });
        const optJson = (await optRes.json()) as {
          ok?: boolean;
          options?: PublicKeyCredentialRequestOptionsJSON;
          challengeId?: string;
          error?: string;
        };
        if (!optRes.ok || !optJson.ok || !optJson.options || !optJson.challengeId) {
          setError(optJson.error ?? "Không thể khởi tạo phiên xác thực Passkey.");
          return;
        }

        const assertion = await startAuthentication({ optionsJSON: optJson.options });

        const verifyRes = await fetch("/api/auth/passkey/login-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            response: assertion,
            challengeId: optJson.challengeId,
          }),
        });
        const verifyJson = (await verifyRes.json()) as { ok?: boolean; error?: string };
        if (!verifyRes.ok || !verifyJson.ok) {
          setError(verifyJson.error ?? "Xác thực Passkey không thành công.");
          return;
        }
        completeRedirect();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Bạn đã huỷ xác thực sinh trắc học hoặc thiết bị chưa có khóa Passkey cho tài khoản này."
            : err instanceof Error
              ? err.message
              : "Không thể hoàn tất đăng nhập Passkey.";
        setError(msg);
      }
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-brand">Bảo mật 2026 · Không cần mật khẩu</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Đăng nhập AnCư</h1>
      <p className="mt-2 text-sm text-muted">
        Đồng bộ tin yêu thích, nhận cảnh báo tin mới khớp bộ lọc, quản lý tin đăng và xác thực danh tính eKYC.
      </p>

      {nextPath && (
        <p className="mt-4 rounded-xl border border-brand/25 bg-brand-soft/50 px-4 py-2.5 text-xs font-medium text-brand-strong">
          Vui lòng đăng nhập để tiếp tục truy cập <code className="font-mono font-semibold">{nextPath}</code>.
        </p>
      )}

      {/* Tabs */}
      <div
        className={cn(
          "mt-6 grid gap-1.5 rounded-2xl bg-surface-2 p-1.5 text-xs font-semibold sm:text-sm",
          demoEnabled ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        <TabBtn
          active={activeTab === "otp"}
          onClick={() => {
            setTab("otp");
            setError(null);
          }}
        >
          <Smartphone className="size-4" /> SĐT OTP
        </TabBtn>
        <TabBtn
          active={activeTab === "passkey"}
          onClick={() => {
            setTab("passkey");
            setError(null);
          }}
        >
          <Fingerprint className="size-4" /> Passkey
        </TabBtn>
        {demoEnabled && (
          <TabBtn
            active={activeTab === "demo"}
            onClick={() => {
              setTab("demo");
              setError(null);
            }}
          >
            <Sparkles className="size-4" /> Demo nhanh
          </TabBtn>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {/* Tab 1: SĐT OTP */}
      {activeTab === "otp" && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (!otpSent) {
              handleSendOtp();
              return;
            }
            const fd = new FormData(e.currentTarget);
            startTransition(async () => {
              const res = await loginWithOtpAction(fd);
              if (!res.ok) {
                setError(res.error ?? "Đăng nhập thất bại.");
              } else {
                completeRedirect();
              }
            });
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="login-otp-phone" className="block text-sm font-medium">
              Số điện thoại
            </label>
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  id="login-otp-phone"
                  required
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  inputMode="tel"
                  suppressHydrationWarning
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (otpSent) {
                      setOtpSent(false);
                      setOtpInfo(null);
                      setOtpCode("");
                    }
                  }}
                  placeholder="0909 123 456"
                  className={authInputCls}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className={cn(authInputCls, "flex items-center text-muted/70")}
                >
                  0909 123 456
                </div>
              )}
            </div>
          </div>

          {otpSent && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="login-otp-name" className="block text-sm font-medium">
                  Họ tên hiển thị (tuỳ chọn)
                </label>
                <div suppressHydrationWarning className="relative">
                  <input
                    id="login-otp-name"
                    name="name"
                    autoComplete="name"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    suppressHydrationWarning
                    placeholder="VD: Nguyễn Minh Quân"
                    className={authInputCls}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="login-otp-code" className="text-sm font-medium">
                    Mã xác thực OTP (Zalo ZNS / SMS)
                  </label>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={handleSendOtp}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-60"
                  >
                    <RefreshCw className="size-3" /> Gửi lại mã OTP
                  </button>
                </div>
                <div suppressHydrationWarning className="relative">
                  <input
                    id="login-otp-code"
                    required
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    suppressHydrationWarning
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Nhập 6 chữ số"
                    className={cn(authInputCls, "font-mono tracking-widest")}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-brand-soft/60 px-3.5 py-2.5 text-xs text-brand-strong space-y-1">
                {otpInfo?.provider === "zalo-zns" && otpInfo.delivered ? (
                  <p>Đã gửi mã OTP 6 chữ số qua Zalo ZNS (hiệu lực 5 phút, tối đa 5 lần nhập sai).</p>
                ) : otpInfo?.provider === "esms" && otpInfo.delivered ? (
                  <p>Đã gửi mã OTP 6 chữ số qua SMS eSMS.vn (hiệu lực 5 phút, tối đa 5 lần nhập sai).</p>
                ) : (
                  <p>Đã phát hành mã OTP mã hoá SHA-256 (hiệu lực 5 phút, tối đa 5 lần nhập sai).</p>
                )}
                {demoEnabled && (
                  <p>
                    Chế độ thử nghiệm: mã OTP vừa tạo là{" "}
                    <strong className="font-mono">{otpInfo?.devCode ?? "123456"}</strong> (mã demo{" "}
                    <strong className="font-mono">123456</strong> cũng được chấp nhận).
                  </p>
                )}
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {otpSent ? "Xác nhận & Đăng nhập" : "Gửi mã OTP"}
          </button>
        </form>
      )}

      {/* Tab 2: Passkey WebAuthn */}
      {activeTab === "passkey" && (
        <div className="mt-6 space-y-4">
          <div className="rounded-2xl border border-brand/30 bg-brand-soft/40 p-5 text-sm">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-white">
                <Fingerprint className="size-6" />
              </span>
              <div>
                <p className="font-semibold">Đăng nhập 1 chạm với Passkey (WebAuthn FIDO2)</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Sử dụng Windows Hello, Touch ID hoặc Face ID thay cho mật khẩu và OTP SMS — chống lừa đảo phishing, đăng nhập dưới 1 giây.
                </p>
                <p className="mt-2 text-xs font-medium text-brand-strong">
                  Trạng thái trình duyệt: {webAuthnSupported ? "Hỗ trợ WebAuthn / Passkey" : "Không hỗ trợ trên trình duyệt này"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-passkey-phone" className="block text-xs font-medium text-muted">
              Số điện thoại tài khoản (tuỳ chọn — để trống dùng Passkey tự nhận diện)
            </label>
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  id="login-passkey-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  value={passkeyPhone}
                  onChange={(e) => setPasskeyPhone(e.target.value)}
                  placeholder="VD: 0903 456 789"
                  className={authInputCls}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className={cn(authInputCls, "flex items-center text-muted/70")}
                >
                  VD: 0903 456 789
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={pending || !webAuthnSupported}
            onClick={handleRealPasskeyLogin}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Fingerprint className="size-4" />}
            Đăng nhập bằng Passkey (WebAuthn)
          </button>

          {demoEnabled ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const res = await loginWithPasskeyDemoAction();
                  if (!res.ok) {
                    setError(res.error ?? "Không thể xác thực Passkey.");
                  } else {
                    completeRedirect();
                  }
                });
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-foreground text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-60"
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Xác thực Passkey (Tài khoản Môi giới mẫu)
            </button>
          ) : (
            <div className="rounded-2xl border border-border bg-surface-2/60 p-4 text-xs leading-relaxed text-muted">
              Nếu chưa liên kết thiết bị này, hãy đăng nhập lần đầu bằng SĐT OTP rồi bấm{" "}
              <strong className="text-foreground">Đăng ký Passkey (WebAuthn)</strong> trong hồ sơ tài khoản.
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Tài khoản Demo */}
      {demoEnabled && activeTab === "demo" && (
        <div className="mt-6 space-y-3">
          <p className="text-xs text-muted">Chọn nhanh một vai trò để trải nghiệm đầy đủ phân quyền của AnCư:</p>
          {(
            [
              {
                kind: "buyer",
                title: "Trần Gia Huy – Khách mua nhà",
                desc: "Chưa eKYC · Trải nghiệm xác thực CCCD, lưu tin, quản lý tài khoản cá nhân",
                icon: UserCheck,
              },
              {
                kind: "agent",
                title: "Nguyễn Hoàng Minh – Môi giới xác thực",
                desc: "Đã eKYC · Có CCHN-79-2026-01234 · Quản lý phễu khách hàng CRM riêng",
                icon: BadgeCheck,
              },
              {
                kind: "moderator",
                title: "Lê Minh Quân – Kiểm duyệt viên",
                desc: "Kiểm duyệt hàng đợi tin đăng mới, xử lý báo cáo tin ảo & quản lý nội dung",
                icon: ShieldCheck,
              },
              {
                kind: "admin",
                title: "Quản trị viên sàn AnCư",
                desc: "Toàn quyền Cổng Quản trị: người dùng, eKYC, VIP, đơn hàng, nhật ký & cài đặt",
                icon: Building2,
              },
            ] as { kind: DemoAccountKey; title: string; desc: string; icon: typeof UserCheck }[]
          ).map(({ kind, title, desc, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const res = await loginDemoAccountAction(kind);
                  if (!res.ok) {
                    setError(res.error ?? "Không thể đăng nhập tài khoản demo.");
                  } else {
                    completeRedirect();
                  }
                });
              }}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-border bg-background p-4 text-left transition hover:border-brand hover:bg-brand-soft/30 disabled:opacity-60"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{title}</p>
                <p className="mt-0.5 text-xs text-muted">{desc}</p>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileView({ user, nextPath }: { user: SessionUser; nextPath: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [kycMsg, setKycMsg] = useState<string | null>(null);
  const [kycErr, setKycErr] = useState<string | null>(null);
  const [passkeyMsg, setPasskeyMsg] = useState<string | null>(null);
  const [passkeyErr, setPasskeyErr] = useState<string | null>(null);
  const webAuthnSupported = useSyncExternalStore(noopSubscribe, hasWebAuthn, () => false);
  const hydrated = useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);

  const canAccessAdmin = user.role === "moderator" || user.role === "admin";
  const canAccessCrm = user.role === "agent" || user.role === "admin";

  function handleRegisterRealPasskey() {
    setPasskeyErr(null);
    setPasskeyMsg(null);
    if (!webAuthnSupported) {
      setPasskeyErr("Trình duyệt hoặc thiết bị này chưa hỗ trợ đăng ký WebAuthn / Passkey.");
      return;
    }
    startTransition(async () => {
      try {
        const optRes = await fetch("/api/auth/passkey/register-options", {
          method: "POST",
        });
        const optJson = (await optRes.json()) as {
          ok?: boolean;
          options?: PublicKeyCredentialCreationOptionsJSON;
          challengeId?: string;
          error?: string;
        };
        if (!optRes.ok || !optJson.ok || !optJson.options || !optJson.challengeId) {
          setPasskeyErr(optJson.error ?? "Không thể tạo yêu cầu đăng ký Passkey.");
          return;
        }

        const attestation = await startRegistration({ optionsJSON: optJson.options });

        const verifyRes = await fetch("/api/auth/passkey/register-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            response: attestation,
            challengeId: optJson.challengeId,
            deviceName: typeof navigator !== "undefined" ? navigator.platform || "Thiết bị hiện tại" : "Passkey",
          }),
        });
        const verifyJson = (await verifyRes.json()) as { ok?: boolean; error?: string };
        if (!verifyRes.ok || !verifyJson.ok) {
          setPasskeyErr(verifyJson.error ?? "Xác minh đăng ký Passkey thất bại.");
          return;
        }

        setPasskeyMsg("Đã đăng ký khóa Passkey FIDO2 thành công cho thiết bị này!");
        router.refresh();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Bạn đã huỷ thao tác đăng ký Passkey trên thiết bị."
            : err instanceof Error
              ? err.message
              : "Không thể đăng ký Passkey.";
        setPasskeyErr(msg);
      }
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">{ROLE_LABEL[user.role]}</span>
              {user.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                  <BadgeCheck className="size-3.5" /> Đã xác thực eKYC
                </span>
              ) : (
                <span className="rounded-full bg-accent/30 px-3 py-1 text-xs font-semibold">Chưa xác thực eKYC</span>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{user.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {user.phone}
              {user.company ? ` · ${user.company}` : ""}
              {user.licenseNo ? ` · ${user.licenseNo}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                startTransition(async () => {
                  await logoutAllDevicesAction();
                  router.refresh();
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-foreground"
            >
              Đăng xuất mọi thiết bị
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                startTransition(async () => {
                  await logoutAction();
                  router.refresh();
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-danger hover:bg-surface-2"
            >
              <LogOut className="size-4" /> Đăng xuất
            </button>
          </div>
        </div>

        {nextPath && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft/40 p-4 text-sm">
            <span className="text-brand-strong">
              Bạn đã đăng nhập. Tiếp tục tới <code className="font-mono font-semibold">{nextPath}</code>?
            </span>
            <Link
              href={nextPath}
              className="inline-flex items-center gap-1 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
            >
              Tiếp tục <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )}

        {/* Passkey WebAuthn registration & toggle */}
        <div className="mt-6 space-y-3 rounded-2xl bg-surface-2/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Fingerprint className="size-6 shrink-0 text-brand" />
              <div>
                <p className="text-sm font-semibold">Bảo mật Passkey FIDO2 (Vân tay / Face ID)</p>
                <p className="text-xs text-muted">
                  {user.passkeyEnabled
                    ? "Đang bật đăng nhập không mật khẩu trên thiết bị này"
                    : "Liên kết thiết bị sinh trắc học để đăng nhập nhanh an toàn"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pending || !webAuthnSupported}
                onClick={handleRegisterRealPasskey}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
              >
                {pending ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                Đăng ký Passkey mới
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  startTransition(async () => {
                    await togglePasskeyAction();
                    router.refresh();
                  });
                }}
                className="rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold transition hover:bg-surface-2 disabled:opacity-60"
              >
                {user.passkeyEnabled ? "Tắt trạng thái Passkey" : "Bật trạng thái Passkey"}
              </button>
            </div>
          </div>
          {passkeyMsg && (
            <p className="rounded-xl bg-brand-soft/60 px-3 py-2 text-xs font-medium text-brand-strong">
              {passkeyMsg}
            </p>
          )}
          {passkeyErr && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">
              {passkeyErr}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {canAccessAdmin && (
            <Link href="/admin" className="rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background hover:opacity-90">
              Mở Cổng Quản trị
            </Link>
          )}
          {canAccessCrm && (
            <Link href="/quan-ly" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong">
              Mở CRM &amp; Quản lý tin
            </Link>
          )}
          <Link href="/tai-khoan" className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold hover:bg-surface-2">
            Khu vực Tài khoản
          </Link>
          <Link href="/bang-gia" className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold hover:bg-surface-2">
            Nâng cấp gói VIP
          </Link>
          <Link href="/da-luu" className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold hover:bg-surface-2">
            Tin &amp; Tìm kiếm đã lưu
          </Link>
        </div>
      </section>

      {/* Xác thực eKYC CCCD */}
      <section id="ekyc" className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ShieldCheck className="size-5 text-brand" /> Xác thực danh tính eKYC (CCCD gắn chip / VNeID)
        </h2>
        <p className="mt-1 text-sm text-muted">
          Tài khoản đã xác thực nhận huy hiệu uy tín, tăng gấp 2,5× lượt liên hệ khi đăng tin và tuân thủ Luật KD BĐS 2023.
        </p>

        {user.verified ? (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-brand-soft/60 p-4 text-sm font-medium text-brand-strong">
            <CheckCircle2 className="size-5 shrink-0" />
            {kycMsg ?? "Danh tính của bạn đã được xác thực thành công. Huy hiệu uy tín đang hiển thị trên hồ sơ."}
          </p>
        ) : (
          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setKycErr(null);
              const fd = new FormData(e.currentTarget);
              startTransition(async () => {
                const res = await completeEkycAction(fd);
                if (!res.ok) setKycErr(res.error ?? "Xác thực không thành công.");
                else {
                  setKycMsg("Xác thực CCCD thành công! Tài khoản đã nhận huy hiệu Đã xác thực eKYC.");
                  router.refresh();
                }
              });
            }}
          >
            {kycErr && <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{kycErr}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="ekyc-cccd" className="block text-sm font-medium">
                  Số CCCD (12 chữ số)
                </label>
                <div suppressHydrationWarning className="relative">
                  {hydrated ? (
                    <input
                      id="ekyc-cccd"
                      required
                      name="cccd"
                      inputMode="numeric"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      pattern="\d{12}"
                      suppressHydrationWarning
                      placeholder="079200012345"
                      className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm font-mono outline-none focus:border-brand"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-11 w-full items-center rounded-xl border border-border bg-background px-3.5 font-mono text-sm text-muted/70"
                    >
                      079200012345
                    </div>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ekyc-fullname" className="block text-sm font-medium">
                  Họ tên trên CCCD
                </label>
                <div suppressHydrationWarning className="relative">
                  {hydrated ? (
                    <input
                      id="ekyc-fullname"
                      required
                      name="fullName"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      suppressHydrationWarning
                      defaultValue={user.name}
                      className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-brand"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-11 w-full items-center truncate rounded-xl border border-border bg-background px-3.5 text-sm text-foreground"
                    >
                      {user.name}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Hoàn tất xác thực eKYC
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition",
        active ? "bg-surface text-foreground shadow-card" : "text-muted hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
