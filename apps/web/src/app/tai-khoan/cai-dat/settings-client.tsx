"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  Loader2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  deleteMyAccountAction,
  exportPersonalDataAction,
  updateNotificationPrefsAction,
} from "@/lib/account-actions";
import { cn } from "@/lib/utils";

interface NotificationPrefs {
  lead: boolean;
  moderation: boolean;
  price: boolean;
  system: boolean;
}

const PREF_ROWS: { key: keyof NotificationPrefs; title: string; desc: string }[] = [
  {
    key: "lead",
    title: "Khách tiềm năng & Lịch xem nhà",
    desc: "Thông báo ngay khi có khách để lại SĐT hoặc đặt lịch xem bất động sản của bạn.",
  },
  {
    key: "moderation",
    title: "Trạng thái kiểm duyệt tin đăng",
    desc: "Cập nhật khi tin đăng được duyệt hiển thị, cần chỉnh sửa hoặc sắp hết hạn.",
  },
  {
    key: "price",
    title: "Cảnh báo giảm giá & Tìm kiếm đã lưu",
    desc: "Báo khi có bất động sản mới khớp bộ lọc đã lưu hoặc thay đổi giá bán.",
  },
  {
    key: "system",
    title: "Thông báo hệ thống & Pháp lý",
    desc: "Cập nhật chính sách bảo mật, bảo trì hệ thống và ưu đãi gói dịch vụ.",
  },
];

export function SettingsClient({
  initialPrefs,
  userName,
}: {
  initialPrefs: NotificationPrefs;
  userName: string;
}) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<NotificationPrefs>(initialPrefs);
  const [prefPending, startPrefTransition] = useTransition();
  const [prefMsg, setPrefMsg] = useState<string | null>(null);

  const [exportPending, startExportTransition] = useTransition();
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deletePending, startDeleteTransition] = useTransition();

  function togglePref(key: keyof NotificationPrefs) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setPrefMsg(null);
    startPrefTransition(async () => {
      await updateNotificationPrefsAction(next);
      setPrefMsg("Đã lưu tuỳ chọn thông báo.");
      router.refresh();
    });
  }

  function handleExportData() {
    setExportMsg(null);
    startExportTransition(async () => {
      const res = await exportPersonalDataAction();
      if (res.ok) {
        const blob = new Blob([res.json], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setExportMsg(`Đã tải xuống tệp ${res.filename} gồm toàn bộ hồ sơ, tin đăng, đơn hàng và dữ liệu đồng bộ.`);
      }
    });
  }

  function handleDeleteAccount() {
    if (confirmText.trim().toUpperCase() !== "XOA TAI KHOAN") return;
    startDeleteTransition(async () => {
      await deleteMyAccountAction();
      router.push("/");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt &amp; Dữ liệu cá nhân</h1>
        <p className="mt-1 text-sm text-muted">
          Tuỳ chỉnh thông báo và thực hiện quyền bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.
        </p>
      </div>

      {/* Tuỳ chọn thông báo */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Bell className="size-5 text-brand" /> Tuỳ chọn nhận thông báo
          </h2>
          {prefPending && (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <Loader2 className="size-3.5 animate-spin" /> Đang lưu…
            </span>
          )}
        </div>

        {prefMsg && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-soft/60 px-3.5 py-2 text-xs font-medium text-brand-strong">
            <CheckCircle2 className="size-4 shrink-0" /> {prefMsg}
          </p>
        )}

        <div className="mt-4 divide-y divide-border">
          {PREF_ROWS.map((row) => {
            const on = prefs[row.key];
            return (
              <div key={row.key} className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-0">
                <div>
                  <p className="text-sm font-semibold">{row.title}</p>
                  <p className="mt-0.5 text-xs text-muted">{row.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={row.title}
                  onClick={() => togglePref(row.key)}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
                    on ? "bg-brand" : "bg-surface-2 ring-1 ring-border",
                  )}
                >
                  <span
                    className={cn(
                      "inline-block size-4 rounded-full bg-white shadow transition-transform",
                      on ? "translate-x-6" : "translate-x-1",
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Nghị định 13/2023/NĐ-CP: Tải dữ liệu cá nhân */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="text-lg font-bold">Quyền dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)</h2>
        <p className="mt-1 text-sm text-muted">
          Bạn có quyền trích xuất bản sao toàn bộ dữ liệu cá nhân mà AnCư đang lưu trữ dưới định dạng JSON chuẩn. Xem thêm tại{" "}
          <Link href="/chinh-sach-bao-mat" className="font-semibold text-brand hover:underline">
            Chính sách bảo mật
          </Link>
          .
        </p>

        {exportMsg && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-brand-soft/60 px-4 py-3 text-xs font-medium text-brand-strong">
            <CheckCircle2 className="size-4 shrink-0" /> {exportMsg}
          </p>
        )}

        <div className="mt-4">
          <button
            type="button"
            disabled={exportPending}
            onClick={handleExportData}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
          >
            {exportPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Tải xuống dữ liệu cá nhân (JSON)
          </button>
        </div>
      </section>

      {/* Danger zone: Yêu cầu xoá tài khoản */}
      <section className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/5 p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
            <ShieldAlert className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-danger">Yêu cầu xoá tài khoản</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Hành động này sẽ khoá vĩnh viễn tài khoản <strong>{userName}</strong>, thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị, xoá dữ liệu đồng bộ và ẩn các tin đăng công khai của bạn theo Nghị định 13/2023/NĐ-CP.
            </p>

            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full border border-danger/40 bg-surface px-4 text-xs font-semibold text-danger transition hover:bg-danger hover:text-white"
              >
                <Trash2 className="size-3.5" /> Yêu cầu xoá tài khoản
              </button>
            ) : (
              <div className="mt-4 space-y-3 rounded-2xl border border-danger/30 bg-surface p-4">
                <label
                  htmlFor="delete-account-confirm"
                  className="flex items-center gap-2 text-xs font-semibold text-danger"
                >
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>
                    Nhập chính xác cụm từ <code className="rounded bg-danger/10 px-1.5 py-0.5 font-mono">XOA TAI KHOAN</code> để xác nhận:
                  </span>
                </label>
                <div suppressHydrationWarning className="relative max-w-xs">
                  <input
                    id="delete-account-confirm"
                    suppressHydrationWarning
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="XOA TAI KHOAN"
                    className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-mono outline-none focus:border-danger"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deletePending || confirmText.trim().toUpperCase() !== "XOA TAI KHOAN"}
                    onClick={handleDeleteAccount}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-danger px-5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    {deletePending && <Loader2 className="size-3.5 animate-spin" />}
                    Xác nhận xoá tài khoản
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setConfirmText("");
                    }}
                    className="rounded-full border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-foreground"
                  >
                    Huỷ bỏ
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
