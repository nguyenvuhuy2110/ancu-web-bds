"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { adminBulkListingAction, adminUpdateListingAction } from "@/lib/admin-actions";
import type { AdminListingItem } from "@/lib/admin-queries";
import { formatDate, formatListingPrice, PROPERTY_TYPE_LABEL, TRANSACTION_LABEL } from "@/lib/format";

function getEffectiveStatus(item: AdminListingItem): string {
  if (item.sold) return "sold";
  if (item.hidden) return "hidden";
  return item.moderationStatus;
}

const STATUS_BADGE_MAP: Record<string, { label: string; tone: "success" | "warn" | "danger" | "neutral" | "info" }> = {
  active: { label: "Đang hiển thị", tone: "success" },
  pending: { label: "Chờ duyệt", tone: "warn" },
  rejected: { label: "Từ chối", tone: "danger" },
  draft: { label: "Nháp", tone: "neutral" },
  hidden: { label: "Đang ẩn", tone: "neutral" },
  sold: { label: "Đã bán / Thuê", tone: "info" },
};

export function TinDangClient({
  listings,
  isAdmin,
}: {
  listings: AdminListingItem[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [expiryModal, setExpiryModal] = useState<{ id: string; title: string; date: string } | null>(
    null,
  );

  function runUpdate(
    id: string,
    patch: { hidden?: boolean; tier?: "vip" | "standard"; sold?: boolean; expiresAt?: string },
    successMsg: string,
  ) {
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminUpdateListingAction(id, patch);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể cập nhật tin đăng." });
          return;
        }
        setNotice({ tone: "success", message: successMsg });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Bạn không có quyền hoặc phiên làm việc đã hết hạn." });
      }
    });
  }

  function runBulk(
    ids: string[],
    op: "approve" | "reject" | "vip" | "hide",
    clearSelection: () => void,
  ) {
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminBulkListingAction(ids, op);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Thao tác hàng loạt thất bại." });
          return;
        }
        clearSelection();
        setNotice({
          tone: "success",
          message: `Đã xử lý thành công ${res.data?.count ?? ids.length} tin đăng.`,
        });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không đủ quyền thực hiện thao tác hàng loạt này." });
      }
    });
  }

  const columns: DataTableColumn<AdminListingItem>[] = [
    {
      key: "listing",
      header: "Tin đăng",
      sortValue: (row) => row.title,
      csvHeader: "Tiêu đề",
      csvValue: (row) => row.title,
      render: (row) => (
        <div className="flex min-w-[175px] max-w-[225px] items-center gap-2.5 xl:max-w-[270px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={row.images[0]}
            alt={row.title}
            className="size-10 shrink-0 rounded-xl border border-border object-cover"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-semibold text-muted">#{row.id}</span>
              <span className="truncate rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                {TRANSACTION_LABEL[row.transaction]} · {PROPERTY_TYPE_LABEL[row.propertyType]}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm font-semibold" title={row.title}>
              {row.title}
            </p>
            <p className="truncate text-xs text-muted">
              {row.district}, {row.city} · {row.agent.name}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "price",
      header: "Giá & Diện tích",
      sortValue: (row) => row.price,
      csvHeader: "Giá",
      csvValue: (row) => formatListingPrice(row),
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-bold text-brand-strong tabular-nums">{formatListingPrice(row)}</p>
          <p className="text-xs text-muted tabular-nums">{row.area} m²</p>
        </div>
      ),
    },
    {
      key: "tier",
      header: "Gói",
      sortValue: (row) => (row.tier === "vip" ? 1 : 0),
      csvHeader: "Gói",
      csvValue: (row) => (row.tier === "vip" ? "VIP" : "Thường"),
      render: (row) =>
        row.tier === "vip" ? (
          <StatusBadge tone="warn">
            <Crown className="size-3" /> VIP
          </StatusBadge>
        ) : (
          <StatusBadge tone="neutral">Thường</StatusBadge>
        ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (row) => getEffectiveStatus(row),
      csvHeader: "Trạng thái",
      csvValue: (row) => STATUS_BADGE_MAP[getEffectiveStatus(row)]?.label ?? row.moderationStatus,
      render: (row) => {
        const eff = getEffectiveStatus(row);
        const meta = STATUS_BADGE_MAP[eff] ?? { label: eff, tone: "neutral" as const };
        return (
          <div className="space-y-1">
            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
            {row.expiresAt && (
              <p className="text-[11px] text-muted">HSD: {formatDate(row.expiresAt)}</p>
            )}
          </div>
        );
      },
    },
    {
      key: "postedAt",
      header: "Ngày đăng",
      sortValue: (row) => row.postedAt,
      csvHeader: "Ngày đăng",
      csvValue: (row) => row.postedAt,
      className: "hidden xl:table-cell",
      render: (row) => (
        <div className="whitespace-nowrap text-xs text-muted">
          <p>{formatDate(row.postedAt)}</p>
          <p className="mt-0.5 tabular-nums">{row.views.toLocaleString("vi-VN")} lượt xem</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              runUpdate(
                row.id,
                { hidden: !row.hidden },
                row.hidden ? `Đã hiển thị lại tin #${row.id}.` : `Đã ẩn tin #${row.id}.`,
              )
            }
            title={row.hidden ? "Hiển thị lại tin" : "Ẩn tin đăng"}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold transition hover:bg-surface-2 disabled:opacity-50"
          >
            {row.hidden ? <Eye className="size-3.5 text-brand" /> : <EyeOff className="size-3.5 text-muted" />}
            <span>{row.hidden ? "Hiện" : "Ẩn"}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                runUpdate(
                  row.id,
                  { tier: row.tier === "vip" ? "standard" : "vip" },
                  `Đã chuyển tin #${row.id} sang gói ${row.tier === "vip" ? "Thường" : "VIP"}.`,
                )
              }
              title="Bật / Tắt VIP (Chỉ Admin)"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold transition hover:bg-surface-2 disabled:opacity-50"
            >
              <Crown className={row.tier === "vip" ? "size-3.5 text-amber-500" : "size-3.5 text-muted"} />
              <span>{row.tier === "vip" ? "Hạ VIP" : "VIP"}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              runUpdate(
                row.id,
                { sold: !row.sold },
                row.sold ? `Đã mở bán lại tin #${row.id}.` : `Đã đánh dấu đã bán cho tin #${row.id}.`,
              )
            }
            aria-label={row.sold ? "Mở lại giao dịch" : "Đánh dấu đã bán / cho thuê"}
            title={row.sold ? "Mở lại giao dịch" : "Đánh dấu đã bán / cho thuê"}
            className="grid size-8 place-items-center rounded-lg border border-border text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-50"
          >
            <Tag className="size-3.5" />
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              setExpiryModal({
                id: row.id,
                title: row.title,
                date: row.expiresAt ? row.expiresAt.slice(0, 10) : "2027-01-31",
              })
            }
            aria-label="Đặt ngày hết hạn hiển thị"
            title="Đặt ngày hết hạn hiển thị"
            className="grid size-8 place-items-center rounded-lg border border-border text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-50"
          >
            <CalendarClock className="size-3.5" />
          </button>

          <Link
            href={`/bat-dong-san/${row.slug}`}
            target="_blank"
            aria-label={`Xem tin #${row.id} trên sàn`}
            title="Xem tin trên sàn"
            className="grid size-8 place-items-center rounded-lg border border-border text-muted transition hover:bg-surface-2 hover:text-brand"
          >
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      ),
    },
  ];

  const filters: DataTableFilter<AdminListingItem>[] = [
    {
      key: "status",
      label: "Trạng thái",
      getValue: (row) => getEffectiveStatus(row),
      options: [
        { value: "active", label: "Đang hiển thị" },
        { value: "pending", label: "Chờ duyệt" },
        { value: "rejected", label: "Từ chối" },
        { value: "draft", label: "Nháp" },
        { value: "hidden", label: "Đang ẩn" },
        { value: "sold", label: "Đã bán" },
      ],
    },
    {
      key: "city",
      label: "Khu vực",
      getValue: (row) => row.citySlug,
      options: [
        { value: "ho-chi-minh", label: "TP.HCM" },
        { value: "ha-noi", label: "Hà Nội" },
        { value: "da-nang", label: "Đà Nẵng" },
      ],
    },
    {
      key: "tier",
      label: "Gói tin",
      getValue: (row) => row.tier,
      options: [
        { value: "vip", label: "VIP" },
        { value: "standard", label: "Thường" },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <AdminNotice
          tone={notice.tone}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <DataTable
        data={listings}
        getRowId={(r) => r.id}
        columns={columns}
        searchPlaceholder="Tìm theo mã tin, tiêu đề, quận/huyện hoặc môi giới…"
        searchValue={(r) => `${r.id} ${r.title} ${r.district} ${r.city} ${r.agent.name}`}
        filters={filters}
        selectable
        csvFilename="danh-sach-tin-dang.csv"
        bulkActions={(selectedIds, clearSelection) => (
          <>
            <button
              type="button"
              disabled={isPending}
              onClick={() => runBulk(selectedIds, "approve", clearSelection)}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="size-3.5" /> Duyệt
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => runBulk(selectedIds, "reject", clearSelection)}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-danger px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <XCircle className="size-3.5" /> Từ chối
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => runBulk(selectedIds, "vip", clearSelection)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <Crown className="size-3.5" /> Nâng VIP
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() => runBulk(selectedIds, "hide", clearSelection)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50"
            >
              <EyeOff className="size-3.5" /> Ẩn tin
            </button>
          </>
        )}
      />

      {/* Expiry Modal */}
      {expiryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setExpiryModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Đặt ngày hết hạn tin đăng"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-float"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Đặt ngày hết hạn hiển thị</h2>
                <p className="mt-0.5 text-xs text-muted line-clamp-2">
                  #{expiryModal.id} · {expiryModal.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpiryModal(null)}
                aria-label="Đóng"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-muted">Ngày hết hạn mới</label>
              <input
                type="date"
                value={expiryModal.date}
                onChange={(e) => setExpiryModal({ ...expiryModal, date: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExpiryModal(null)}
                className="h-9 rounded-xl border border-border px-4 text-xs font-semibold hover:bg-surface-2"
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={isPending || !expiryModal.date}
                onClick={() => {
                  const target = expiryModal;
                  setExpiryModal(null);
                  runUpdate(
                    target.id,
                    { expiresAt: new Date(`${target.date}T23:59:59.000Z`).toISOString() },
                    `Đã cập nhật hạn hiển thị tin #${target.id} đến ${target.date}.`,
                  );
                }}
                className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
              >
                Lưu hạn hiển thị
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
