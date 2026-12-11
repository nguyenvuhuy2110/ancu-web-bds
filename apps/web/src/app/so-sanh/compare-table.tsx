"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, Award, Check, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { MAX_COMPARE, useCompare } from "@/lib/compare";
import {
  formatListingPrice,
  formatPricePerM2,
  LEGAL_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_LABEL,
} from "@/lib/format";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};

export function CompareTable({ listings }: { listings: Listing[] }) {
  const { ids, toggle, remove, clear } = useCompare();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [onlyDiff, setOnlyDiff] = useState(false);

  const selected = ids
    .map((id) => listings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));

  const remaining = listings.filter((l) => !ids.includes(l.id));

  if (!hydrated) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Đang tải bảng so sánh">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">So sánh bất động sản</h1>
          <p className="mt-1 text-sm text-muted">
            Đang tải danh sách bất động sản đã chọn để đối chiếu thông số, pháp lý và tiện ích…
          </p>
        </div>
        <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
      </div>
    );
  }

  if (selected.length === 0) {
    return (
      <div className="space-y-10">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">So sánh bất động sản</h1>
          <p className="mt-2 text-muted">
            Chọn tối đa {MAX_COMPARE} bất động sản để đối chiếu giá, đơn giá/m², pháp lý và tiện ích trên cùng một bảng.
          </p>
        </div>

        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border px-6 py-16 text-center">
          <ArrowLeftRight className="size-10 text-muted" />
          <h2 className="mt-4 text-lg font-semibold">Chưa có bất động sản nào trong bảng so sánh</h2>
          <p className="mt-1 max-w-md text-sm text-muted">
            Bấm biểu tượng hai mũi tên trên thẻ tin bất kỳ hoặc chọn nhanh từ danh sách nổi bật bên dưới.
          </p>
          <Link href="/tim-kiem" className="mt-6 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">
            Tìm bất động sản
          </Link>
        </div>

        <div>
          <h2 className="text-lg font-semibold">Chọn nhanh để so sánh thử</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {listings.slice(0, 4).map((l, idx) => (
              <button
                key={l.id}
                type="button"
                onClick={() => toggle(l.id)}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left shadow-card transition hover:border-brand"
              >
                <div className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                  <Image
                    src={l.images[0]}
                    alt=""
                    fill
                    priority={idx === 0}
                    sizes="56px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-brand-strong">{formatListingPrice(l)}</p>
                  <p className="line-clamp-1 text-xs font-medium">{l.title}</p>
                  <p className="text-[11px] text-muted">{l.area} m² · {l.district}</p>
                </div>
                <Plus className="size-4 shrink-0 text-brand" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const sameTx = new Set(selected.map((l) => l.transaction)).size === 1;
  const minPrice = sameTx && selected.length >= 2 ? Math.min(...selected.map((l) => l.price)) : null;
  const saleItems = selected.filter((l) => l.transaction === "ban" && l.area > 0);
  const minPerM2 =
    saleItems.length >= 2 ? Math.min(...saleItems.map((l) => Math.round(l.price / l.area))) : null;
  const maxArea = selected.length >= 2 ? Math.max(...selected.map((l) => l.area)) : null;

  interface SpecRow {
    label: string;
    values: { text: string; highlight?: string }[];
  }

  const rows: SpecRow[] = [
    {
      label: "Giao dịch",
      values: selected.map((l) => ({ text: TRANSACTION_LABEL[l.transaction] })),
    },
    {
      label: "Loại hình",
      values: selected.map((l) => ({ text: PROPERTY_TYPE_LABEL[l.propertyType] })),
    },
    {
      label: "Giá niêm yết",
      values: selected.map((l) => ({
        text: formatListingPrice(l),
        highlight: minPrice !== null && l.price === minPrice ? "Giá tốt nhất" : undefined,
      })),
    },
    {
      label: "Đơn giá / m²",
      values: selected.map((l) => {
        const perM2 = formatPricePerM2(l);
        const raw = l.transaction === "ban" && l.area > 0 ? Math.round(l.price / l.area) : null;
        return {
          text: perM2 ?? "— (Thuê theo tháng)",
          highlight: minPerM2 !== null && raw === minPerM2 ? "Đơn giá thấp nhất" : undefined,
        };
      }),
    },
    {
      label: "Diện tích",
      values: selected.map((l) => ({
        text: `${l.area} m²`,
        highlight: maxArea !== null && l.area === maxArea ? "Rộng nhất" : undefined,
      })),
    },
    {
      label: "Phòng ngủ",
      values: selected.map((l) => ({ text: l.bedrooms > 0 ? `${l.bedrooms} PN` : "—" })),
    },
    {
      label: "Phòng tắm",
      values: selected.map((l) => ({ text: l.bathrooms > 0 ? `${l.bathrooms} WC` : "—" })),
    },
    {
      label: "Số tầng",
      values: selected.map((l) => ({ text: l.floors ? `${l.floors} tầng` : "—" })),
    },
    {
      label: "Hướng",
      values: selected.map((l) => ({ text: l.direction ?? "Chưa cập nhật" })),
    },
    {
      label: "Pháp lý",
      values: selected.map((l) => ({ text: LEGAL_LABEL[l.legal] })),
    },
    {
      label: "Nội thất",
      values: selected.map((l) => ({ text: l.furnished ? "Đầy đủ nội thất" : "Cơ bản / thô" })),
    },
    {
      label: "Dự án",
      values: selected.map((l) => ({ text: l.project ?? "Nhà lẻ / khu dân cư" })),
    },
    {
      label: "Khu vực",
      values: selected.map((l) => ({ text: `${l.district}, ${l.city}` })),
    },
    {
      label: "Trải nghiệm số",
      values: selected.map((l) => {
        const tags = [l.videoUrl && "Video Tour", l.has3dTour && "Tour 360°"].filter(Boolean);
        return { text: tags.length ? tags.join(" · ") : "Ảnh tiêu chuẩn" };
      }),
    },
    {
      label: "Người đăng",
      values: selected.map((l) => ({
        text: `${l.agent.name}${l.verified ? " (Đã xác thực)" : ""}`,
      })),
    },
  ];

  const visibleRows = onlyDiff
    ? rows.filter((r) => new Set(r.values.map((v) => v.text)).size > 1)
    : rows;

  const allAmenities = Array.from(new Set(selected.flatMap((l) => l.amenities)));
  const visibleAmenities = onlyDiff
    ? allAmenities.filter((a) => !selected.every((l) => l.amenities.includes(a)))
    : allAmenities;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            So sánh bất động sản ({selected.length}/{MAX_COMPARE})
          </h1>
          <p className="mt-1 text-sm text-muted">
            Đối chiếu trực quan thông số, pháp lý và tiện ích giữa các lựa chọn của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selected.length >= 2 && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium select-none">
              <input
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
                type="checkbox"
                name="onlyDiff"
                checked={onlyDiff}
                onChange={(e) => setOnlyDiff(e.target.checked)}
                className="accent-[var(--brand)]"
              />
              Chỉ hiện điểm khác biệt
            </label>
          )}
          {selected.length < MAX_COMPARE && remaining.length > 0 && (
            <select
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
              name="addListing"
              aria-label="Thêm bất động sản vào bảng so sánh"
              value=""
              onChange={(e) => {
                if (e.target.value) toggle(e.target.value);
              }}
              className="h-10 max-w-60 cursor-pointer rounded-full border border-brand bg-surface px-4 text-sm font-medium text-brand-strong outline-none"
            >
              <option value="">+ Thêm bất động sản…</option>
              {remaining.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatListingPrice(l)} – {l.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-foreground"
          >
            <Trash2 className="size-4" /> Xoá tất cả
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
        <table
          className={cn(
            "w-full table-fixed border-collapse text-left text-sm",
            selected.length >= 4
              ? "min-w-[920px]"
              : selected.length === 3
                ? "min-w-[780px]"
                : "min-w-[680px]",
          )}
        >
          <colgroup>
            <col className="w-[180px]" />
            {selected.map((l) => (
              <col
                key={l.id}
                style={{ width: `calc((100% - 180px) / ${selected.length})` }}
              />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-border align-top">
              <th className="w-[180px] bg-surface-2/60 p-4 text-xs font-semibold uppercase tracking-wider text-muted">
                Bất động sản
              </th>
              {selected.map((l, idx) => (
                <th key={l.id} className="p-4 align-top font-normal">
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-surface-2">
                    <Image
                      src={l.images[0]}
                      alt={l.title}
                      fill
                      priority={idx === 0}
                      sizes={
                        selected.length <= 2
                          ? "(min-width: 1024px) 40vw, 320px"
                          : "(min-width: 1024px) 24vw, 260px"
                      }
                      className="object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => remove(l.id)}
                      aria-label={`Bỏ ${l.title}`}
                      className="glass absolute right-2 top-2 grid size-7 place-items-center rounded-full shadow-card hover:bg-surface"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <p className="mt-3 text-lg font-bold leading-7 text-brand-strong tabular-nums">
                    {formatListingPrice(l)}
                  </p>
                  <Link
                    href={`/bat-dong-san/${l.slug}`}
                    className="mt-1 line-clamp-2 min-h-[2.5rem] font-semibold leading-5 hover:underline"
                  >
                    {l.title}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visibleRows.map((row) => (
              <tr key={row.label} className="hover:bg-surface-2/40">
                <th scope="row" className="bg-surface-2/40 p-4 font-medium text-muted">
                  {row.label}
                </th>
                {row.values.map((v, idx) => (
                  <td key={selected[idx].id} className="break-words p-4">
                    <span className={cn(v.highlight && "font-bold text-brand-strong")}>{v.text}</span>
                    {v.highlight && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-strong">
                        <Award className="size-3" /> {v.highlight}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}

            {visibleAmenities.length > 0 && (
              <tr className="bg-surface-2/70">
                <th colSpan={selected.length + 1} className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted">
                  Tiện ích đi kèm
                </th>
              </tr>
            )}
            {visibleAmenities.map((amenity) => (
              <tr key={amenity} className="hover:bg-surface-2/40">
                <th scope="row" className="bg-surface-2/40 p-3.5 font-medium text-muted">
                  {amenity}
                </th>
                {selected.map((l) => {
                  const hasIt = l.amenities.includes(amenity);
                  return (
                    <td key={l.id} className="p-3.5">
                      {hasIt ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-brand-strong">
                          <Check className="size-4 text-brand" /> Có
                        </span>
                      ) : (
                        <span className="text-muted/50">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="size-4 text-brand" />
        Nhãn nổi bật tự động tính trên các bất động sản cùng loại giao dịch đang chọn.
      </p>
    </div>
  );
}
