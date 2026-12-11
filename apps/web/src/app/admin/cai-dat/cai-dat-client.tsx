"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Globe,
  Megaphone,
  Phone,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { AdminNotice } from "@/components/admin/admin-ui";
import { adminSaveSettingsAction } from "@/lib/admin-actions";
import type { PlatformSettings } from "@/lib/store";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

export function CaiDatClient({ initialSettings }: { initialSettings: PlatformSettings }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [settings, setSettings] = useState<PlatformSettings>(initialSettings);
  const [newKeyword, setNewKeyword] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function addKeyword() {
    const clean = newKeyword.trim();
    if (!clean) return;
    if (!settings.bannedKeywords.includes(clean)) {
      setSettings((prev) => ({
        ...prev,
        bannedKeywords: [...prev.bannedKeywords, clean],
      }));
    }
    setNewKeyword("");
  }

  function removeKeyword(kw: string) {
    setSettings((prev) => ({
      ...prev,
      bannedKeywords: prev.bannedKeywords.filter((item) => item !== kw),
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminSaveSettingsAction(settings);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Lưu cấu hình thất bại." });
          return;
        }
        setNotice({
          tone: "success",
          message: "Đã lưu cài đặt sàn và ghi nhận vào nhật ký kiểm toán.",
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không có quyền thay đổi cấu hình hệ thống." });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Contact & Announcement Banner */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Phone className="size-4 text-brand" /> Thông tin vận hành &amp; Thông báo toàn sàn
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="hotline" className="block text-xs font-semibold text-muted">
              Hotline chăm sóc khách hàng
            </label>
            <div suppressHydrationWarning className="relative mt-1.5">
              {hydrated ? (
                <input
                  id="hotline"
                  name="hotline"
                  value={settings.hotline}
                  onChange={(e) => setSettings({ ...settings, hotline: e.target.value })}
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none focus:border-brand"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-10 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {settings.hotline}
                </div>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="supportEmail" className="block text-xs font-semibold text-muted">
              Email hỗ trợ &amp; pháp chế
            </label>
            <div suppressHydrationWarning className="relative mt-1.5">
              {hydrated ? (
                <input
                  id="supportEmail"
                  name="supportEmail"
                  type="email"
                  value={settings.supportEmail}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none focus:border-brand"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-10 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
                >
                  {settings.supportEmail}
                </div>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="banner" className="block text-xs font-semibold text-muted">
              Banner thông báo nổi bật (Thanh thông báo đầu trang)
            </label>
            <div suppressHydrationWarning className="relative mt-1.5">
              {hydrated ? (
                <input
                  id="banner"
                  name="announcementBanner"
                  value={settings.announcementBanner}
                  onChange={(e) => setSettings({ ...settings, announcementBanner: e.target.value })}
                  placeholder="Để trống nếu muốn ẩn thanh thông báo…"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none focus:border-brand"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className={cn(
                    "flex h-10 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-sm",
                    settings.announcementBanner ? "text-foreground" : "text-muted/70",
                  )}
                >
                  {settings.announcementBanner || "Để trống nếu muốn ẩn thanh thông báo…"}
                </div>
              )}
            </div>
            {settings.announcementBanner.trim() && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-brand/25 bg-brand-soft/80 px-3.5 py-2 text-xs font-medium text-brand-strong">
                <Megaphone className="size-3.5 shrink-0" />
                <span>Xem trước: {settings.announcementBanner}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* AI Moderation & Banned Keywords */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Sparkles className="size-4 text-brand" /> Kiểm duyệt tự động AI &amp; Từ khoá cấm
        </h2>

        <div className="mt-4 space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="autoApproveScore" className="text-xs font-semibold text-muted">
                Ngưỡng điểm AI Compliance đủ điều kiện tự duyệt
              </label>
              <span className="rounded-full bg-brand-soft px-3 py-0.5 font-mono text-xs font-bold text-brand-strong">
                {settings.autoApproveMinScore} / 100 điểm
              </span>
            </div>
            <div suppressHydrationWarning className="mt-2 flex h-5 items-center">
              {hydrated ? (
                <input
                  id="autoApproveScore"
                  name="autoApproveMinScore"
                  type="range"
                  min={50}
                  max={100}
                  step={1}
                  value={settings.autoApproveMinScore}
                  onChange={(e) =>
                    setSettings({ ...settings, autoApproveMinScore: Number(e.target.value) })
                  }
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="w-full accent-[var(--brand)]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
                >
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{
                      width: `${Math.max(0, Math.min(100, (settings.autoApproveMinScore - 50) * 2))}%`,
                    }}
                  />
                </div>
              )}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>50 (Nới lỏng)</span>
              <span>80 (Cân bằng)</span>
              <span>100 (Kiểm duyệt thủ công nghiêm ngặt)</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted">
              Danh sách từ khoá cấm trong tin đăng ({settings.bannedKeywords.length})
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {settings.bannedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger/8 px-3 py-1 text-xs font-semibold text-danger"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeKeyword(kw)}
                    aria-label={`Xoá từ khoá ${kw}`}
                    className="rounded-full p-0.5 hover:bg-danger/15"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <div suppressHydrationWarning className="relative min-w-0 flex-1">
                {hydrated ? (
                  <input
                    id="newBannedKeyword"
                    name="newKeyword"
                    type="text"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addKeyword();
                      }
                    }}
                    placeholder="Thêm từ khoá cấm mới (VD: sinh lời 200%, bao lỗ)…"
                    aria-label="Thêm từ khoá cấm mới"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    suppressHydrationWarning
                    className="h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-9 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-xs text-muted/70"
                  >
                    Thêm từ khoá cấm mới (VD: sinh lời 200%, bao lỗ)…
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={addKeyword}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-border bg-surface-2 px-3.5 text-xs font-semibold hover:bg-surface"
              >
                <Plus className="size-3.5" /> Thêm
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Default SEO Title */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Globe className="size-4 text-brand" /> Tiêu đề SEO mặc định
        </h2>
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label htmlFor="seoTitle" className="text-xs font-semibold text-muted">
              Tiêu đề SEO mặc định
            </label>
            <span className="text-[11px] text-muted">{settings.defaultSeoTitle.length} ký tự</span>
          </div>
          <div suppressHydrationWarning className="relative mt-1.5">
            {hydrated ? (
              <input
                id="seoTitle"
                name="defaultSeoTitle"
                value={settings.defaultSeoTitle}
                onChange={(e) => setSettings({ ...settings, defaultSeoTitle: e.target.value })}
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                suppressHydrationWarning
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none focus:border-brand"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-10 w-full items-center truncate rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
              >
                {settings.defaultSeoTitle}
              </div>
            )}
          </div>
          <div className="mt-3 rounded-xl border border-border bg-surface-2/50 p-3.5">
            <p className="text-[11px] text-muted">https://ancu.vn</p>
            <p className="mt-0.5 text-sm font-semibold text-brand-strong">
              {settings.defaultSeoTitle || "AnCư — Sàn Bất động sản AI"}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Nền tảng tìm kiếm, định giá AVM và xác thực pháp lý bất động sản minh bạch tại Việt Nam.
            </p>
          </div>
        </div>
      </section>

      {/* Maintenance Mode */}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/12 text-danger">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">Chế độ bảo trì hệ thống</h2>
              <p className="mt-0.5 text-xs text-muted">
                Khi bật, hệ thống đánh dấu trạng thái bảo trì để tạm dừng nhận giao dịch và đăng tin mới.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5">
            <span suppressHydrationWarning className="inline-flex items-center">
              {hydrated ? (
                <input
                  id="maintenanceMode"
                  name="maintenanceMode"
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  suppressHydrationWarning
                  className="size-5 accent-[var(--danger)]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-block size-5 rounded border border-border bg-surface"
                />
              )}
            </span>
            <span className="text-xs font-bold">
              {settings.maintenanceMode ? "ĐANG BẬT BẢO TRÌ" : "Tắt (Bình thường)"}
            </span>
          </label>
        </div>

        {settings.maintenanceMode && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-danger/35 bg-danger/10 px-4 py-2.5 text-xs font-semibold text-danger">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Chế độ bảo trì đang được chọn. Hãy kiểm tra kỹ trước khi lưu cấu hình lên sàn.
            </span>
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white shadow-card transition hover:bg-brand-strong disabled:opacity-50"
        >
          <Save className="size-4" />
          {isPending ? "Đang lưu cấu hình…" : "Lưu toàn bộ cài đặt"}
        </button>
      </div>
    </form>
  );
}
