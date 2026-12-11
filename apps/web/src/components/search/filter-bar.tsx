"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { CITIES } from "@/lib/data/locations";
import { formatPrice, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FilterState {
  q?: string;
  transaction?: string;
  propertyType?: string;
  city?: string;
  district?: string;
  price?: string;
  area?: string;
  bedrooms?: string;
  kw?: string;
  sort?: string;
  view?: string;
}

const PRICE_PRESETS = {
  ban: [
    ["", "Mọi mức giá"],
    ["0-2000000000", "Dưới 2 tỷ"],
    ["2000000000-5000000000", "2 – 5 tỷ"],
    ["5000000000-10000000000", "5 – 10 tỷ"],
    ["10000000000-20000000000", "10 – 20 tỷ"],
    ["20000000000-", "Trên 20 tỷ"],
  ],
  thue: [
    ["", "Mọi mức giá"],
    ["0-10000000", "Dưới 10 triệu/tháng"],
    ["10000000-20000000", "10 – 20 triệu/tháng"],
    ["20000000-50000000", "20 – 50 triệu/tháng"],
    ["50000000-", "Trên 50 triệu/tháng"],
  ],
} as const;

const SALE_PRICE_THRESHOLD = 300_000_000;

interface SelectOptionGroup {
  label: string;
  options: [string, string][];
}

export function FilterBar({ state }: { state: FilterState }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(patch: Partial<FilterState>) {
    const next: FilterState = { ...state, ...patch };
    if (patch.city !== undefined && patch.city !== state.city) next.district = undefined;
    if (
      patch.transaction !== undefined &&
      patch.transaction !== state.transaction &&
      patch.price === undefined
    ) {
      next.price = undefined;
    }
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) params.set(k, v);
    startTransition(() => router.push(`/tim-kiem${params.size ? `?${params}` : ""}`, { scroll: false }));
  }

  function handlePriceChange(raw: string) {
    if (!raw) {
      update({ price: undefined });
      return;
    }
    if (raw.startsWith("ban:") || raw.startsWith("thue:")) {
      const colonIdx = raw.indexOf(":");
      const tx = raw.slice(0, colonIdx);
      const price = raw.slice(colonIdx + 1);
      update({ transaction: tx, price });
      return;
    }
    update({ price: raw });
  }

  const city = CITIES.find((c) => c.slug === state.city);
  const isAllTransactions = !state.transaction;

  const groupedPrices: SelectOptionGroup[] | undefined = isAllTransactions
    ? [
        {
          label: "Mua bán",
          options: PRICE_PRESETS.ban
            .slice(1)
            .map(([v, l]) => [`ban:${v}`, l] as [string, string]),
        },
        {
          label: "Cho thuê",
          options: PRICE_PRESETS.thue
            .slice(1)
            .map(([v, l]) => [`thue:${v}`, l] as [string, string]),
        },
      ]
    : undefined;

  const flatPriceOptions: [string, string][] = isAllTransactions
    ? state.price
      ? [
          ["", "Mọi mức giá"],
          [state.price, priceLabel(state.price)],
        ]
      : [["", "Mọi mức giá"]]
    : (() => {
        const tx = state.transaction === "thue" ? "thue" : "ban";
        const presets = PRICE_PRESETS[tx].map(([v, l]) => [v, l] as [string, string]);
        return state.price && !presets.some(([v]) => v === state.price)
          ? [...presets, [state.price, priceLabel(state.price, tx)] as [string, string]]
          : presets;
      })();

  const hasFilters = Boolean(
    state.q ||
      state.transaction ||
      state.propertyType ||
      state.city ||
      state.price ||
      state.bedrooms ||
      state.kw ||
      state.area,
  );
  const clearHref = state.view ? `/tim-kiem?view=${encodeURIComponent(state.view)}` : "/tim-kiem";

  return (
    <div className="relative z-10 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface/95 p-2.5 shadow-card">
      <span className="hidden items-center gap-1.5 pl-2 pr-1 text-xs font-semibold uppercase tracking-wider text-muted xl:inline-flex">
        <SlidersHorizontal className="size-3.5 text-brand-strong" aria-hidden="true" />
        Bộ lọc
      </span>

      <Segmented
        value={state.transaction ?? ""}
        onChange={(v) => update({ transaction: v || undefined })}
        options={[
          ["", "Tất cả"],
          ["ban", "Mua"],
          ["thue", "Thuê"],
        ]}
      />
      <Select
        label="Loại BĐS"
        value={state.propertyType ?? ""}
        onChange={(v) => update({ propertyType: v || undefined })}
        options={[["", "Mọi loại"], ...Object.entries(PROPERTY_TYPE_LABEL)]}
      />
      <Select
        label="Thành phố"
        value={state.city ?? ""}
        onChange={(v) => update({ city: v || undefined })}
        options={[["", "Toàn quốc"], ...CITIES.map((c) => [c.slug, c.shortName] as [string, string])]}
      />
      {city && (
        <Select
          label="Khu vực"
          value={state.district ?? ""}
          onChange={(v) => update({ district: v || undefined })}
          options={[["", "Mọi khu vực"], ...city.districts.map((d) => [d.slug, d.name] as [string, string])]}
        />
      )}
      <Select
        label="Mức giá"
        value={state.price ?? ""}
        onChange={handlePriceChange}
        options={flatPriceOptions}
        groups={groupedPrices}
      />
      <Select
        label="Phòng ngủ"
        value={state.bedrooms ?? ""}
        onChange={(v) => update({ bedrooms: v || undefined })}
        options={[
          ["", "Số phòng ngủ"],
          ["1", "1+ PN"],
          ["2", "2+ PN"],
          ["3", "3+ PN"],
          ["4", "4+ PN"],
        ]}
      />
      <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
        {pending && <Loader2 className="size-4 animate-spin text-brand-strong" aria-label="Đang tải" />}
        {hasFilters && (
          <button
            type="button"
            onClick={() => startTransition(() => router.push(clearHref, { scroll: false }))}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3.5 text-xs font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" /> Xoá lọc
          </button>
        )}
        <Select
          label="Sắp xếp"
          value={state.sort ?? ""}
          onChange={(v) => update({ sort: v || undefined })}
          options={[
            ["", "Mới nhất"],
            ["gia-tang", "Giá tăng dần"],
            ["gia-giam", "Giá giảm dần"],
            ["dien-tich", "Diện tích lớn"],
          ]}
        />
      </div>
    </div>
  );
}

function priceLabel(range: string, transaction?: string): string {
  const [min, max] = range.split("-").map((v) => (v ? Number(v) : 0));
  const peak = Math.max(min, max);
  const isRent =
    transaction === "thue" || (!transaction && peak > 0 && peak < SALE_PRICE_THRESHOLD);
  const suffix = isRent ? "/tháng" : "";
  if (min && max) return `${formatPrice(min)} – ${formatPrice(max)}${suffix}`;
  if (max) return `Dưới ${formatPrice(max)}${suffix}`;
  return `Trên ${formatPrice(min)}${suffix}`;
}

function Select({
  label,
  value,
  onChange,
  options,
  groups,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][] | readonly (readonly [string, string])[];
  groups?: SelectOptionGroup[];
}) {
  return (
    <label className="relative min-w-0 max-w-full">
      <span className="sr-only">{label}</span>
      <select
        name={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        suppressHydrationWarning
        data-lpignore="true"
        data-1p-ignore="true"
        className={cn(
          "h-10 max-w-full cursor-pointer appearance-none truncate rounded-full border pl-3.5 pr-8 text-sm font-medium outline-none transition hover:border-brand/60 focus:border-brand",
          value
            ? "border-brand bg-brand-soft font-semibold text-brand-strong"
            : "border-border bg-background text-foreground",
        )}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v} className="bg-surface text-foreground">
            {l}
          </option>
        ))}
        {groups?.map((g) => (
          <optgroup key={g.label} label={g.label} className="bg-surface text-foreground">
            {g.options.map(([v, l]) => (
              <option key={v} value={v} className="bg-surface text-foreground">
                {l}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M5.25 7.5 10 12.25 14.75 7.5z" />
      </svg>
    </label>
  );
}

function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div
      className="inline-flex max-w-full flex-wrap rounded-full border border-border bg-background p-1"
      role="radiogroup"
      aria-label="Loại giao dịch"
    >
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
            value === v
              ? "bg-foreground text-background shadow-card"
              : "text-muted hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
