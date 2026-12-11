"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, BadgeCheck, CalendarCheck, CheckCircle2, Loader2, MessageCircle, MessageSquare, Phone } from "lucide-react";
import { CalendarExportButton } from "@/components/calendar-export-button";
import { submitViewingLead } from "@/lib/actions";
import type { Agent, PropertyType, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

const inputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-brand";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function ContactCard({
  agent,
  listingTitle,
  listingSlug,
  transaction,
  propertyType,
}: {
  agent: Agent;
  listingTitle: string;
  listingSlug: string;
  transaction?: TransactionType;
  propertyType?: PropertyType;
}) {
  const hydrated = useHydrated();
  const [showPhone, setShowPhone] = useState(false);
  const isLand = propertyType === "dat-nen" || /^đất nền\b/i.test(listingTitle);
  const isOffice = propertyType === "van-phong";
  const isRental = transaction === "thue";
  const viewingHeading = isOffice
    ? "Đặt lịch xem văn phòng"
    : isLand
      ? "Đặt lịch xem đất"
      : "Đặt lịch xem nhà";
  const viewingDateLabel = isOffice
    ? "Ngày xem văn phòng"
    : isLand
      ? "Ngày xem đất"
      : "Ngày xem nhà";
  const viewingEventPrefix = isOffice ? "Xem văn phòng" : isLand ? "Xem đất" : "Xem nhà";
  const notePlaceholder = isRental
    ? "Ghi chú (VD: xem buổi chiều, hỏi thời hạn thuê & cọc…)"
    : isLand
      ? "Ghi chú (VD: xem thực địa buổi chiều, kiểm tra lộ giới…)"
      : isOffice
        ? "Ghi chú (VD: xem văn phòng buổi chiều, hỏi mặt bằng & pháp lý…)"
        : "Ghi chú (VD: xem buổi chiều, cần tư vấn vay…)";
  const [result, setResult] = useState<{
    aiScore: number;
    viewingDate: string;
    guestName: string;
    note?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const masked = agent.phone.replace(/\d{3}$/, "•••");

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-strong">
          {initials(agent.name)}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-semibold">
            {agent.verified ? (
              <Link href={`/moi-gioi/${agent.id}`} className="truncate hover:text-brand-strong hover:underline">
                {agent.name}
              </Link>
            ) : (
              <span className="truncate">{agent.name}</span>
            )}
            {agent.verified && <BadgeCheck className="size-4 shrink-0 text-brand" aria-label="Đã xác thực" />}
          </p>
          <p className="truncate text-sm text-muted">{agent.company ?? "Người đăng cá nhân"}</p>
        </div>
      </div>
      {agent.licenseNo && (
        <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          Chứng chỉ hành nghề: <span className="font-medium text-foreground">{agent.licenseNo}</span>
        </p>
      )}
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span>Tỷ lệ phản hồi {agent.responseRate}%</span>
        {agent.verified && (
          <Link href={`/moi-gioi/${agent.id}`} className="font-medium text-brand hover:underline">
            Xem hồ sơ →
          </Link>
        )}
      </div>

      <div className="mt-4 grid gap-2">
        {showPhone ? (
          <a
            href={`tel:${agent.phone.replace(/\s/g, "")}`}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-4 py-3 font-semibold text-white hover:bg-brand-strong"
          >
            <Phone className="size-4" /> {agent.phone}
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setShowPhone(true)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-4 py-3 font-semibold text-white hover:bg-brand-strong"
          >
            <Phone className="size-4" /> {masked} · Hiện số
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/tin-nhan?listing=${listingSlug}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-3 py-2.5 text-sm font-semibold text-brand-strong hover:bg-brand-soft"
          >
            <MessageSquare className="size-4" /> Nhắn trực tiếp
          </Link>
          <a
            href={`https://zalo.me/${agent.phone.replace(/\s/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-2.5 text-sm font-semibold hover:bg-surface-2"
          >
            <MessageCircle className="size-4" /> Nhắn Zalo
          </a>
        </div>
      </div>

      <form
        className="mt-5 space-y-2 border-t border-border pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          const fd = new FormData(e.currentTarget);
          const viewingDate = String(fd.get("date") ?? "").trim();
          const guestName = String(fd.get("name") ?? "").trim();
          const note = String(fd.get("note") ?? "").trim() || undefined;
          startTransition(async () => {
            try {
              const res = await submitViewingLead(fd);
              if (res.ok) {
                setResult({ aiScore: res.aiScore, viewingDate, guestName, note });
              } else {
                setError(
                  res.error ?? "Không thể gửi yêu cầu đặt lịch lúc này. Vui lòng kiểm tra thông tin và thử lại.",
                );
              }
            } catch {
              setError("Kết nối tạm gián đoạn. Vui lòng thử lại sau giây lát.");
            }
          });
        }}
      >
        <p className="flex items-center gap-2 text-sm font-semibold">
          <CalendarCheck className="size-4 text-brand" /> {viewingHeading}
        </p>
        {result ? (
          <div className="space-y-2.5 rounded-xl bg-brand-soft p-3.5 text-sm text-brand-strong">
            <p className="flex items-start gap-2 font-medium">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              Đã lưu lịch hẹn! {agent.name} sẽ liên hệ xác nhận sớm nhất.
            </p>
            <p className="text-xs text-muted">
              Điểm ưu tiên Lead AI: <strong>{result.aiScore}/100</strong> ·{" "}
              <Link href="/quan-ly" className="font-semibold text-brand-strong underline">
                Xem trong CRM
              </Link>
            </p>
            <CalendarExportButton
              className="w-full"
              label="Thêm vào lịch (.ics)"
              event={{
                uid: `ancu-viewing-${listingSlug}-${result.viewingDate}`,
                title: `${viewingEventPrefix}: ${listingTitle}`,
                location: listingTitle,
                dateIso: result.viewingDate,
                description: [
                  `Khách đặt lịch: ${result.guestName}`,
                  `Chuyên viên phụ trách: ${agent.name} (${agent.phone})`,
                  result.note ? `Ghi chú: ${result.note}` : "",
                ]
                  .filter(Boolean)
                  .join("\n"),
                organizerName: agent.name,
              }}
            />
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2.5 text-xs font-medium text-danger"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="name"
                  autoComplete="name"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder="Họ tên"
                  className={inputCls}
                />
              ) : (
                <div aria-hidden="true" className={cn(inputCls, "flex items-center truncate text-muted")}>
                  Họ tên
                </div>
              )}
            </div>
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  pattern="[0-9 +]{9,13}"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder="Số điện thoại"
                  className={inputCls}
                />
              ) : (
                <div aria-hidden="true" className={cn(inputCls, "flex items-center truncate text-muted")}>
                  Số điện thoại
                </div>
              )}
            </div>
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="date"
                  type="date"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  aria-label={viewingDateLabel}
                  className={inputCls}
                />
              ) : (
                <div aria-hidden="true" className={cn(inputCls, "flex items-center truncate text-muted")}>
                  {viewingDateLabel}
                </div>
              )}
            </div>
            <div suppressHydrationWarning className="relative">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  name="note"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder={notePlaceholder}
                  className={inputCls}
                />
              ) : (
                <div aria-hidden="true" className={cn(inputCls, "flex items-center truncate text-muted")}>
                  {notePlaceholder}
                </div>
              )}
            </div>
            <input suppressHydrationWarning type="hidden" name="listing" value={listingTitle} />
            <input suppressHydrationWarning type="hidden" name="listingSlug" value={listingSlug} />
            <button
              type="submit"
              disabled={pending || !hydrated}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background hover:opacity-90 disabled:opacity-60"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Gửi yêu cầu
            </button>
            <p className="text-[11px] leading-snug text-muted">
              Bằng việc gửi, bạn đồng ý chia sẻ thông tin liên hệ với người đăng tin theo Chính sách bảo vệ dữ liệu cá nhân.
            </p>
          </>
        )}
      </form>
    </div>
  );
}
