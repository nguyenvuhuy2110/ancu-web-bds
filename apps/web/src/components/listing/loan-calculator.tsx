"use client";

import { useId, useState } from "react";
import { AlertTriangle, Calculator, CheckCircle2, Landmark } from "lucide-react";
import { formatPrice, formatVnd } from "@/lib/format";
import { BANK_OFFERS, calculateMortgage, evaluatePreApproval, type MortgageMethod } from "@/lib/mortgage";
import { cn } from "@/lib/utils";

/** Tính khoản vay theo 4 ngân hàng VN, hỗ trợ Trả đều & Dư nợ giảm dần + Duyệt vay sơ bộ DTI */
export function LoanCalculator({ price }: { price: number }) {
  const [bankId, setBankId] = useState(BANK_OFFERS[0].id);
  const [ratio, setRatio] = useState(70);
  const [years, setYears] = useState(20);
  const [rate, setRate] = useState(BANK_OFFERS[0].rate);
  const [method, setMethod] = useState<MortgageMethod>("annuity");
  const [incomeMillion, setIncomeMillion] = useState("150");
  const id = useId();

  const result = calculateMortgage({
    price,
    loanPercent: ratio,
    years,
    annualRate: rate,
    method,
  });

  const incomeVnd = Math.max(0, Number(incomeMillion) || 0) * 1_000_000;
  const preApproval = evaluatePreApproval(result.firstMonthPayment, incomeVnd);

  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Calculator className="size-5 text-brand" /> Ước tính khoản vay &amp; Duyệt sơ bộ
        </h2>
        <div className="inline-flex rounded-full border border-border bg-background p-1 text-xs font-semibold">
          {(
            [
              ["annuity", "Trả đều"],
              ["reducing", "Dư nợ giảm dần"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => setMethod(m)}
              className={cn(
                "rounded-full px-3 py-1 transition",
                method === m ? "bg-foreground text-background" : "text-muted hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Chọn gói lãi suất ngân hàng */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BANK_OFFERS.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={bankId === b.id}
            onClick={() => {
              setBankId(b.id);
              setRate(b.rate);
              if (ratio > b.maxLtv) setRatio(b.maxLtv);
            }}
            className={cn(
              "rounded-xl border p-2.5 text-left transition",
              bankId === b.id
                ? "border-brand bg-brand-soft/60"
                : "border-border bg-background hover:border-foreground/30",
            )}
          >
            <p className="flex items-center gap-1 text-xs font-bold">
              <Landmark className="size-3.5 text-brand" /> {b.name}
            </p>
            <p className="mt-0.5 text-sm font-bold text-brand-strong">{b.rate.toLocaleString("vi-VN")}%/năm</p>
            <p className="text-[10px] text-muted">{b.note}</p>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div className="space-y-5">
          <Range id={`${id}-ratio`} label="Tỷ lệ vay" value={ratio} min={10} max={80} step={5} suffix="%" onChange={setRatio} />
          <Range id={`${id}-years`} label="Thời hạn" value={years} min={5} max={35} step={1} suffix=" năm" onChange={setYears} />
          <Range id={`${id}-rate`} label="Lãi suất" value={rate} min={5} max={14} step={0.1} suffix="%/năm" onChange={setRate} />
        </div>

        <div className="flex flex-col justify-center rounded-2xl bg-brand-soft p-5">
          <p className="text-sm text-muted">
            {method === "reducing" ? "Trả tháng đầu (dư nợ giảm dần)" : "Trả hàng tháng (trả đều)"}
          </p>
          <p className="mt-1 text-3xl font-bold text-brand-strong">{formatVnd(result.firstMonthPayment)}</p>
          {method === "reducing" && (
            <p className="mt-0.5 text-xs text-muted">Tháng cuối chỉ còn: {formatVnd(result.lastMonthPayment)}</p>
          )}
          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Số tiền vay" value={formatPrice(result.loanAmount)} />
            <Row label="Vốn tự có cần chuẩn bị" value={formatPrice(result.upfront)} />
            <Row label="Tổng lãi phải trả" value={formatPrice(result.totalInterest)} />
          </dl>
        </div>
      </div>

      {/* Kiểm tra duyệt vay sơ bộ (DTI) */}
      <div className="mt-5 rounded-2xl border border-border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={`${id}-income`} className="text-xs font-semibold text-foreground">
            Kiểm tra duyệt vay sơ bộ · Thu nhập hộ gia đình (triệu/tháng):
          </label>
          <input
            suppressHydrationWarning
            id={`${id}-income`}
            name="householdIncomeMillion"
            type="number"
            min={10}
            step={10}
            data-lpignore="true"
            data-1p-ignore="true"
            value={incomeMillion}
            onChange={(e) => setIncomeMillion(e.target.value)}
            className="h-9 w-28 rounded-xl border border-border bg-surface px-3 text-right text-sm font-bold outline-none focus:border-brand"
          />
        </div>
        <p
          className={cn(
            "mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium",
            preApproval.level === "good" && "bg-brand-soft/60 text-brand-strong",
            preApproval.level === "tight" && "bg-amber-500/15 text-amber-800 dark:text-amber-200",
            preApproval.level === "high" && "bg-danger/15 text-danger",
          )}
        >
          {preApproval.approved ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" />
          )}
          <span>{preApproval.message}</span>
        </p>
      </div>

      <p className="mt-3 text-xs text-muted">
        Kết quả mang tính tham khảo. Lãi suất thực tế phụ thuộc chính sách từng ngân hàng và hồ sơ tín dụng.
      </p>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function Range({
  id,
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <label htmlFor={id} className="text-muted">
          {label}
        </label>
        <span className="font-semibold">
          {value.toLocaleString("vi-VN")}
          {suffix}
        </span>
      </div>
      <input
        suppressHydrationWarning
        id={id}
        type="range"
        data-lpignore="true"
        data-1p-ignore="true"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--brand)]"
      />
    </div>
  );
}
