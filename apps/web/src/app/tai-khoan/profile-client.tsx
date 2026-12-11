"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  CloudUpload,
  CreditCard,
  Fingerprint,
  Heart,
  Loader2,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  submitKycApplicationAction,
  syncUserLocalDataAction,
  updateProfileAction,
} from "@/lib/account-actions";
import type { UserProfileBundle } from "@/lib/account-queries";
import type { UserRole } from "@/lib/auth";
import { logoutAction, logoutAllDevicesAction, togglePasskeyAction } from "@/lib/auth-actions";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { readLocalAccountSnapshot } from "./local-data-sync";

const ROLE_LABEL: Record<UserRole, string> = {
  user: "Khách hàng",
  agent: "Môi giới xác thực",
  moderator: "Kiểm duyệt viên",
  admin: "Quản trị viên",
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const inputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

function ProfileInputField({
  id,
  label,
  hydrated,
  previewValue,
  placeholder,
  disabled,
  mono,
  children,
}: {
  id: string;
  label: string;
  hydrated: boolean;
  previewValue?: string;
  placeholder?: string;
  disabled?: boolean;
  mono?: boolean;
  children: React.ReactNode;
}) {
  const display = previewValue || placeholder || "";
  const isPlaceholder = !previewValue && Boolean(placeholder);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div suppressHydrationWarning className="relative">
        {hydrated ? (
          children
        ) : (
          <div
            aria-hidden="true"
            className={cn(
              inputCls,
              "flex items-center truncate",
              disabled && "opacity-70",
              mono && "font-mono",
              isPlaceholder ? "text-muted/70" : "text-foreground",
            )}
          >
            {display}
          </div>
        )}
      </div>
    </div>
  );
}

export function ProfileClient({ bundle }: { bundle: UserProfileBundle }) {
  const { user, record, latestKyc, syncedData, stats } = bundle;
  const router = useRouter();
  const hydrated = useHydrated();

  const [profilePending, startProfileTransition] = useTransition();
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [kycPending, startKycTransition] = useTransition();
  const [kycMsg, setKycMsg] = useState<string | null>(null);
  const [kycErr, setKycErr] = useState<string | null>(null);

  const [secPending, startSecTransition] = useTransition();
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const kycStatus = record.kycStatus;
  const syncedTotal =
    syncedData.favorites.length + syncedData.priceWatches.length + syncedData.savedSearches.length;

  return (
    <div className="space-y-6">
      {/* Tổng quan hồ sơ */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brand-soft text-lg font-bold text-brand-strong">
              {getInitials(record.name)}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">
                  {ROLE_LABEL[user.role]}
                </span>
                {kycStatus === "verified" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                    <BadgeCheck className="size-3.5" /> Đã xác thực eKYC
                  </span>
                ) : kycStatus === "pending" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    <Clock className="size-3.5" /> Hồ sơ eKYC đang chờ duyệt
                  </span>
                ) : (
                  <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-muted">
                    Chưa xác thực eKYC
                  </span>
                )}
              </div>
              <h1 className="mt-2.5 text-2xl font-bold tracking-tight">{record.name}</h1>
              <p className="mt-1 text-sm text-muted">
                {record.phone}
                {record.email ? ` · ${record.email}` : ""}
                {record.company ? ` · ${record.company}` : ""}
              </p>
              {record.licenseNo && (
                <p className="mt-1 text-xs font-medium text-brand-strong">
                  Chứng chỉ hành nghề: <span className="font-mono">{record.licenseNo}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={secPending}
              onClick={() => {
                startSecTransition(async () => {
                  await logoutAllDevicesAction();
                  router.push("/dang-nhap");
                  router.refresh();
                });
              }}
              className="rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-60"
            >
              Đăng xuất mọi thiết bị
            </button>
            <button
              type="button"
              disabled={secPending}
              onClick={() => {
                startSecTransition(async () => {
                  await logoutAction();
                  router.push("/");
                  router.refresh();
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-danger transition hover:bg-surface-2 disabled:opacity-60"
            >
              <LogOut className="size-3.5" /> Đăng xuất
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            href="/tai-khoan/tin-cua-toi"
            icon={Building2}
            label="Tin của tôi"
            value={String(stats.listingsCount)}
            sub={`${stats.activeListingsCount} đang hiển thị`}
          />
          <StatTile
            href="/tai-khoan/thong-bao"
            icon={Bell}
            label="Thông báo chưa đọc"
            value={String(stats.unreadNotificationsCount)}
            sub="Cập nhật trực tiếp"
          />
          <StatTile
            href="/tai-khoan/thanh-toan"
            icon={CreditCard}
            label="Đơn hàng dịch vụ"
            value={String(stats.ordersCount)}
            sub="Xem & tải hoá đơn"
          />
          <StatTile
            href={user.role === "agent" || user.role === "admin" ? "/quan-ly" : "/da-luu"}
            icon={user.role === "agent" || user.role === "admin" ? Users : Heart}
            label={user.role === "agent" || user.role === "admin" ? "Lead CRM của tôi" : "Dữ liệu đã đồng bộ"}
            value={String(user.role === "agent" || user.role === "admin" ? stats.leadsCount : syncedTotal)}
            sub={
              user.role === "agent" || user.role === "admin"
                ? "Phễu khách hàng riêng"
                : `${syncedData.favorites.length} yêu thích · ${syncedData.savedSearches.length} tìm kiếm`
            }
          />
        </div>
      </section>

      {/* Cập nhật thông tin hồ sơ */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="text-lg font-bold">Thông tin cá nhân</h2>
        <p className="mt-1 text-sm text-muted">
          Cập nhật tên hiển thị, email nhận hoá đơn điện tử và thông tin đơn vị môi giới.
        </p>

        {profileMsg && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-brand-soft/60 px-4 py-3 text-sm font-medium text-brand-strong">
            <CheckCircle2 className="size-4 shrink-0" /> {profileMsg}
          </p>
        )}
        {profileErr && (
          <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {profileErr}
          </p>
        )}

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setProfileErr(null);
            setProfileMsg(null);
            const fd = new FormData(e.currentTarget);
            startProfileTransition(async () => {
              const res = await updateProfileAction(fd);
              if (!res.ok) {
                setProfileErr(res.error ?? "Không thể cập nhật hồ sơ.");
              } else {
                setProfileMsg("Đã lưu thông tin hồ sơ và làm mới phiên đăng nhập.");
                router.refresh();
              }
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <ProfileInputField
              id="profile-name"
              label="Họ và tên"
              hydrated={hydrated}
              previewValue={record.name}
            >
              <input
                id="profile-name"
                suppressHydrationWarning
                required
                name="name"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                defaultValue={record.name}
                className={inputCls}
              />
            </ProfileInputField>

            <ProfileInputField
              id="profile-phone"
              label="Số điện thoại (đã xác thực OTP)"
              hydrated={hydrated}
              previewValue={record.phone}
              disabled
            >
              <input
                id="profile-phone"
                suppressHydrationWarning
                disabled
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                value={record.phone}
                className={cn(inputCls, "opacity-70")}
              />
            </ProfileInputField>

            <ProfileInputField
              id="profile-email"
              label="Email liên hệ"
              hydrated={hydrated}
              previewValue={record.email ?? ""}
              placeholder="tenban@ancu.vn"
            >
              <input
                id="profile-email"
                suppressHydrationWarning
                name="email"
                type="email"
                inputMode="email"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                defaultValue={record.email ?? ""}
                placeholder="tenban@ancu.vn"
                className={inputCls}
              />
            </ProfileInputField>

            <ProfileInputField
              id="profile-company"
              label="Công ty / Sàn giao dịch"
              hydrated={hydrated}
              previewValue={record.company ?? ""}
              placeholder="VD: AnCư Realty"
            >
              <input
                id="profile-company"
                suppressHydrationWarning
                name="company"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                defaultValue={record.company ?? ""}
                placeholder="VD: AnCư Realty"
                className={inputCls}
              />
            </ProfileInputField>
          </div>

          <button
            type="submit"
            disabled={profilePending}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60"
          >
            {profilePending && <Loader2 className="size-4 animate-spin" />}
            Lưu thay đổi hồ sơ
          </button>
        </form>
      </section>

      {/* Xác thực eKYC & CCHN */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ShieldCheck className="size-5 text-brand" /> Xác thực eKYC &amp; Chứng chỉ hành nghề (CCHN)
            </h2>
            <p className="mt-1 text-sm text-muted">
              {kycStatus === "verified"
                ? "Tài khoản của bạn đã hoàn tất xác thực danh tính eKYC theo Luật Kinh doanh BĐS 2023."
                : "Nộp thông tin CCCD và CCHN theo Luật Kinh doanh BĐS 2023 để nhận huy hiệu xác thực uy tín từ Quản trị viên."}
            </p>
          </div>
          {kycStatus === "verified" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
              <BadgeCheck className="size-3.5" /> Đã xác thực eKYC
            </span>
          ) : (
            latestKyc && (
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  latestKyc.status === "approved"
                    ? "bg-brand-soft text-brand-strong"
                    : latestKyc.status === "rejected"
                      ? "bg-danger/15 text-danger"
                      : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
                )}
              >
                {latestKyc.status === "approved"
                  ? "Hồ sơ đã duyệt"
                  : latestKyc.status === "rejected"
                    ? "Hồ sơ bị từ chối"
                    : "Đang chờ thẩm định"}
              </span>
            )
          )}
        </div>

        {kycStatus === "verified" ? (
          <div className="mt-4 rounded-2xl border border-brand/30 bg-brand-soft/40 p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white">
                <BadgeCheck className="size-5" />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-bold text-brand-strong">
                  Hồ sơ định danh eKYC đã được phê duyệt
                </p>
                <p className="text-xs leading-relaxed text-foreground/85">
                  Huy hiệu xác thực đang hiển thị trên hồ sơ cá nhân, tin đăng và Danh bạ Môi giới của bạn.
                </p>
                <dl className="mt-3 grid gap-2 pt-1 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-border/70 bg-surface px-3 py-2">
                    <dt className="text-muted">Trạng thái eKYC</dt>
                    <dd className="mt-0.5 font-semibold text-brand-strong">Đã xác thực</dd>
                  </div>
                  {record.licenseNo && (
                    <div className="rounded-xl border border-border/70 bg-surface px-3 py-2">
                      <dt className="text-muted">Chứng chỉ hành nghề</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-foreground">{record.licenseNo}</dd>
                    </div>
                  )}
                  {(record.company || latestKyc) && (
                    <div className="rounded-xl border border-border/70 bg-surface px-3 py-2">
                      <dt className="text-muted">{record.company ? "Đơn vị công tác" : "Mã hồ sơ"}</dt>
                      <dd className="mt-0.5 truncate font-semibold text-foreground">
                        {record.company ?? latestKyc?.id}
                      </dd>
                    </div>
                  )}
                </dl>
                {latestKyc && (
                  <p className="pt-1 text-xs text-muted">
                    Mã hồ sơ: <span className="font-mono text-foreground">{latestKyc.id}</span> · CCCD:{" "}
                    <span className="font-mono text-foreground">{latestKyc.cccdMasked}</span> · Duyệt ngày{" "}
                    {formatDate(latestKyc.reviewedAt ?? latestKyc.submittedAt)}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {latestKyc && (
              <div className="mt-4 rounded-2xl bg-surface-2/70 p-4 text-xs">
                <p className="font-semibold text-foreground">
                  Mã hồ sơ: <span className="font-mono">{latestKyc.id}</span> · Nộp ngày {formatDate(latestKyc.submittedAt)}
                </p>
                <p className="mt-1 text-muted">
                  CCCD: <span className="font-mono">{latestKyc.cccdMasked}</span>
                  {latestKyc.licenseNo ? ` · CCHN: ${latestKyc.licenseNo}` : ""}
                  {latestKyc.company ? ` · ${latestKyc.company}` : ""}
                </p>
                {latestKyc.note && <p className="mt-1 text-muted">Ghi chú: {latestKyc.note}</p>}
              </div>
            )}

            {kycMsg && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-brand-soft/60 px-4 py-3 text-sm font-medium text-brand-strong">
                <CheckCircle2 className="size-4 shrink-0" /> {kycMsg}
              </p>
            )}
            {kycErr && (
              <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
                {kycErr}
              </p>
            )}

            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                setKycErr(null);
                setKycMsg(null);
                const fd = new FormData(e.currentTarget);
                startKycTransition(async () => {
                  const res = await submitKycApplicationAction(fd);
                  if (!res.ok) {
                    setKycErr(res.error ?? "Không thể nộp hồ sơ xác thực.");
                  } else {
                    setKycMsg(
                      `Đã gửi hồ sơ xác thực ${res.submissionId} tới Quản trị viên. Bạn sẽ nhận thông báo khi hồ sơ được duyệt.`,
                    );
                    router.refresh();
                  }
                });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <ProfileInputField
                  id="kyc-cccd"
                  label="Số CCCD (12 chữ số)"
                  hydrated={hydrated}
                  placeholder="079200012345"
                  mono
                >
                  <input
                    id="kyc-cccd"
                    suppressHydrationWarning
                    required
                    name="cccd"
                    inputMode="numeric"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    pattern="\d{12}"
                    placeholder="079200012345"
                    className={cn(inputCls, "font-mono")}
                  />
                </ProfileInputField>

                <ProfileInputField
                  id="kyc-license-no"
                  label="Số CCHN môi giới (nếu có)"
                  hydrated={hydrated}
                  previewValue={record.licenseNo ?? ""}
                  placeholder="VD: CCHN-79-2026-01234"
                  mono
                >
                  <input
                    id="kyc-license-no"
                    suppressHydrationWarning
                    name="licenseNo"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    defaultValue={record.licenseNo ?? ""}
                    placeholder="VD: CCHN-79-2026-01234"
                    className={cn(inputCls, "font-mono")}
                  />
                </ProfileInputField>

                <ProfileInputField
                  id="kyc-company"
                  label="Đơn vị công tác"
                  hydrated={hydrated}
                  previewValue={record.company ?? ""}
                  placeholder="VD: AnCư Realty"
                >
                  <input
                    id="kyc-company"
                    suppressHydrationWarning
                    name="company"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    defaultValue={record.company ?? ""}
                    placeholder="VD: AnCư Realty"
                    className={inputCls}
                  />
                </ProfileInputField>
              </div>

              <ProfileInputField
                id="kyc-note"
                label="Ghi chú bổ sung (tuỳ chọn)"
                hydrated={hydrated}
                placeholder="VD: CCHN do Sở Xây dựng TP.HCM cấp năm 2026"
              >
                <input
                  id="kyc-note"
                  suppressHydrationWarning
                  name="note"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder="VD: CCHN do Sở Xây dựng TP.HCM cấp năm 2026"
                  className={inputCls}
                />
              </ProfileInputField>

              <button
                type="submit"
                disabled={kycPending}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-60"
              >
                {kycPending && <Loader2 className="size-4 animate-spin" />}
                Gửi hồ sơ eKYC / CCHN duyệt
              </button>
            </form>
          </>
        )}
      </section>

      {/* Passkey & Đồng bộ dữ liệu */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
              <Fingerprint className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">Bảo mật Passkey (WebAuthn)</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {user.passkeyEnabled
                  ? "Đang bật đăng nhập 1 chạm không cần OTP bằng Windows Hello, Face ID hoặc Touch ID."
                  : "Chưa liên kết Passkey. Bật ngay để bảo vệ tài khoản trước lừa đảo phishing."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={secPending}
            onClick={() => {
              startSecTransition(async () => {
                await togglePasskeyAction();
                router.refresh();
              });
            }}
            className={cn(
              "mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold transition disabled:opacity-60",
              user.passkeyEnabled
                ? "border border-border bg-background hover:bg-surface-2"
                : "bg-brand text-white hover:bg-brand-strong",
            )}
          >
            {user.passkeyEnabled ? "Tắt Passkey trên thiết bị" : "Kích hoạt Passkey"}
          </button>
        </section>

        <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
              <CloudUpload className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">Đồng bộ dữ liệu thiết bị</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Tự động sao lưu Tin đã lưu ({syncedData.favorites.length}), Theo dõi giá ({syncedData.priceWatches.length}) và Tìm kiếm đã lưu ({syncedData.savedSearches.length}) lên tài khoản.
              </p>
              {syncMsg && <p className="mt-2 text-xs font-medium text-brand-strong">{syncMsg}</p>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={secPending}
              onClick={() => {
                const snap = readLocalAccountSnapshot();
                startSecTransition(async () => {
                  const res = await syncUserLocalDataAction(snap);
                  setSyncMsg(`Đã đồng bộ ${res.syncedCount} mục từ trình duyệt lên tài khoản.`);
                  router.refresh();
                });
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
            >
              Đồng bộ ngay
            </button>
            <Link
              href="/da-luu"
              className="inline-flex h-10 items-center rounded-full px-4 text-xs font-semibold text-brand hover:underline"
            >
              Mở trang Đã lưu
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatTile({
  href,
  icon: Icon,
  label,
  value,
  sub,
}: {
  href: string;
  icon: typeof Building2;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-border bg-surface-2/40 p-4 transition hover:border-brand hover:bg-brand-soft/30"
    >
      <div className="flex items-center justify-between text-muted">
        <span className="text-xs font-medium">{label}</span>
        <Icon className="size-4 text-brand transition group-hover:scale-110" />
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </Link>
  );
}
