"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, CheckCircle2, Compass, ShieldAlert } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";
import { formatPrice, formatVnd } from "@/lib/format";
import type { PropertyType, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  calculateTransferCosts,
  evaluateFengShui,
  matchListingDirection,
  type Gender,
} from "@/lib/vietnam-tools";

export function OwnershipInsights({
  price,
  transaction,
  propertyType,
  direction,
}: {
  price: number;
  transaction: TransactionType;
  propertyType: PropertyType;
  direction?: string;
}) {
  const showCosts = transaction === "ban";
  const showFengShui = Boolean(direction);
  const [tab, setTab] = useState<"costs" | "fengshui">(showCosts ? "costs" : "fengshui");
  const [birthYear, setBirthYear] = useState(1990);
  const [gender, setGender] = useState<Gender>("nam");

  const costs = useMemo(
    () => (showCosts ? calculateTransferCosts({ price, propertyType }) : null),
    [price, propertyType, showCosts],
  );

  const profile = useMemo(() => evaluateFengShui(birthYear, gender), [birthYear, gender]);
  const verdict = useMemo(() => matchListingDirection(profile, direction), [profile, direction]);

  if (!showCosts && !showFengShui) return null;

  const activeTab = showCosts ? (showFengShui ? tab : "costs") : "fengshui";
  const heading = showCosts
    ? showFengShui
      ? "Chi phí sở hữu & Phong thủy hướng nhà"
      : "Chi phí sở hữu & Thuế phí sang tên"
    : "Phong thủy hướng nhà & Mệnh gia chủ";
  const subtitle = showCosts
    ? showFengShui
      ? `Ước tính nhanh thuế phí sang tên ${CURRENT_YEAR} và độ hợp mệnh Bát Trạch`
      : `Ước tính nhanh thuế phí sang tên ${CURRENT_YEAR} và tổng vốn mua trọn gói`
    : "Đánh giá hướng ban công, ánh sáng và độ hợp mệnh Bát Trạch theo năm sinh";

  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{heading}</h2>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
        {showCosts && showFengShui && (
          <div className="inline-flex rounded-full border border-border bg-surface-2 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab("costs")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                activeTab === "costs" ? "bg-surface text-foreground shadow-card" : "text-muted hover:text-foreground",
              )}
            >
              <Calculator className="size-3.5" /> Thuế phí sang tên
            </button>
            <button
              type="button"
              onClick={() => setTab("fengshui")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition",
                activeTab === "fengshui" ? "bg-surface text-foreground shadow-card" : "text-muted hover:text-foreground",
              )}
            >
              <Compass className="size-3.5" /> Xem hợp hướng
            </button>
          </div>
        )}
      </div>

      {activeTab === "costs" && costs && (
        <div className="mt-5 space-y-4">
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-surface-2/70 p-3.5">
              <dt className="text-xs text-muted">Lệ phí trước bạ (0,5%)</dt>
              <dd className="mt-1 font-bold">{formatVnd(costs.registrationFee)}</dd>
            </div>
            <div className="rounded-2xl bg-surface-2/70 p-3.5">
              <dt className="text-xs text-muted">Công chứng &amp; Thẩm định</dt>
              <dd className="mt-1 font-bold">{formatVnd(costs.notaryFee + costs.appraisalAndCertFee)}</dd>
            </div>
            <div className="rounded-2xl bg-brand-soft/70 p-3.5">
              <dt className="text-xs font-medium text-brand-strong">Tổng vốn mua trọn gói</dt>
              <dd className="mt-1 font-bold text-brand-strong">{formatPrice(costs.buyerTotalCashNeeded)}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Thuế TNCN bên bán dự kiến (2%): {formatVnd(costs.personalIncomeTax)}</span>
            <Link
              href="/cong-cu?tab=finance"
              className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:underline"
            >
              Mô phỏng dòng tiền &amp; ROI 5 năm <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}

      {activeTab === "fengshui" && verdict && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Năm sinh gia chủ</span>
              <input
                suppressHydrationWarning
                name="ownerBirthYear"
                type="number"
                min={1940}
                max={2020}
                data-lpignore="true"
                data-1p-ignore="true"
                value={birthYear}
                onChange={(e) => setBirthYear(Number(e.target.value) || 1990)}
                className="h-10 w-28 rounded-xl border border-border bg-background px-3 text-sm font-semibold outline-none focus:border-brand"
              />
            </label>
            <div className="inline-flex overflow-hidden rounded-xl border border-border">
              {(["nam", "nu"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={cn(
                    "h-10 px-3.5 text-xs font-semibold transition",
                    gender === g ? "bg-brand text-white" : "bg-background text-muted hover:text-foreground",
                  )}
                >
                  {g === "nam" ? "Nam" : "Nữ"}
                </button>
              ))}
            </div>
            <span className="rounded-full bg-surface-2 px-3 py-2 text-xs font-semibold">
              Cung {profile.trigram} ({profile.element}) · {profile.group}
            </span>
          </div>

          <div
            className={cn(
              "flex items-start gap-3 rounded-2xl p-4 text-sm",
              verdict.auspicious
                ? "bg-brand-soft/70 text-brand-strong"
                : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
            )}
          >
            {verdict.auspicious ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            ) : (
              <ShieldAlert className="mt-0.5 size-5 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                Hướng {verdict.direction}: Cung {verdict.star} ({verdict.auspicious ? "Hợp mệnh" : "Cần hóa giải"})
              </p>
              <p className="mt-0.5 text-xs opacity-90">{verdict.meaning}</p>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href="/cong-cu?tab=fengshui"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong hover:underline"
            >
              Xem thêm các căn hợp mệnh tuổi {birthYear} <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
