"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Package, Pencil, Plus, Power, Save, Tag, X } from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import {
  adminSavePromoAction,
  adminTogglePromoAction,
  adminUpdatePlanAction,
} from "@/lib/admin-actions";
import { formatVnd } from "@/lib/format";
import type { PromoCodeRecord, ServicePlanRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

interface PlanFormState {
  id: string;
  name: string;
  tagline: string;
  price: string;
  period: string;
  badge: string;
  appliesToListing: boolean;
  active: boolean;
  featuresText: string;
}

interface PromoFormState {
  code: string;
  discountPercent: string;
  maxUses: string;
  description: string;
  active: boolean;
}

export function GoiDichVuClient({
  plans,
  promos,
}: {
  plans: ServicePlanRecord[];
  promos: PromoCodeRecord[];
}) {
  const router = useRouter();
  const [editingPlan, setEditingPlan] = useState<PlanFormState | null>(null);
  const [promoForm, setPromoForm] = useState<PromoFormState | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function openPlanEditor(plan: ServicePlanRecord) {
    setEditingPlan({
      id: plan.id,
      name: plan.name,
      tagline: plan.tagline,
      price: String(plan.price),
      period: plan.period,
      badge: plan.badge ?? "",
      appliesToListing: plan.appliesToListing,
      active: plan.active,
      featuresText: plan.features.join("\n"),
    });
  }

  function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan) return;
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminUpdatePlanAction({
          id: editingPlan.id,
          name: editingPlan.name,
          tagline: editingPlan.tagline,
          price: Math.max(0, Number(editingPlan.price) || 0),
          period: editingPlan.period,
          badge: editingPlan.badge.trim() || undefined,
          appliesToListing: editingPlan.appliesToListing,
          active: editingPlan.active,
          features: editingPlan.featuresText
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
        });
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể lưu gói dịch vụ." });
          return;
        }
        setEditingPlan(null);
        setNotice({ tone: "success", message: `Đã cập nhật gói "${editingPlan.name}".` });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Cập nhật gói thất bại." });
      }
    });
  }

  function handleSavePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!promoForm) return;
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminSavePromoAction({
          code: promoForm.code,
          discountPercent: Math.max(1, Math.min(90, Number(promoForm.discountPercent) || 10)),
          maxUses: Math.max(1, Number(promoForm.maxUses) || 100),
          uses: 0,
          active: promoForm.active,
          description: promoForm.description,
        });
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể lưu mã khuyến mãi." });
          return;
        }
        const savedCode = promoForm.code.trim().toUpperCase();
        setPromoForm(null);
        setNotice({ tone: "success", message: `Đã lưu mã khuyến mãi ${savedCode}.` });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Lưu mã khuyến mãi thất bại." });
      }
    });
  }

  function handleTogglePromo(code: string) {
    setNotice(null);
    startTransition(async () => {
      const res = await adminTogglePromoAction(code);
      if (res.ok) {
        setNotice({
          tone: "success",
          message: `Đã ${res.data?.active ? "kích hoạt" : "tạm ngưng"} mã ${code}.`,
        });
        router.refresh();
      } else {
        setNotice({ tone: "error", message: res.error ?? "Không thể cập nhật trạng thái mã." });
      }
    });
  }

  return (
    <div className="space-y-8">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Service Plans Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Package className="size-5 text-brand" /> Gói dịch vụ hiển thị ({plans.length})
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col justify-between rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">{plan.name}</h3>
                      {plan.badge && <StatusBadge tone="brand">{plan.badge}</StatusBadge>}
                      <StatusBadge tone={plan.active ? "success" : "neutral"}>
                        {plan.active ? "Đang mở bán" : "Tạm ẩn"}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-xs text-muted">{plan.tagline}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="whitespace-nowrap text-lg font-bold text-brand-strong tabular-nums">
                      {plan.price === 0 ? "Miễn phí" : formatVnd(plan.price)}
                    </p>
                    <p className="whitespace-nowrap text-[11px] text-muted">/ {plan.period}</p>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 border-t border-border/70 pt-3.5 text-xs">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-muted">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-brand" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-3.5">
                <span className="font-mono text-[11px] text-muted">
                  ID: {plan.id} · {plan.appliesToListing ? "Gắn vào tin đăng" : "Gói tài khoản"}
                </span>
                <button
                  type="button"
                  onClick={() => openPlanEditor(plan)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-surface-2"
                >
                  <Pencil className="size-3.5 text-brand" /> Chỉnh sửa gói
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Promo Codes Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Tag className="size-5 text-brand" /> Mã khuyến mãi ({promos.length})
          </h2>
          <button
            type="button"
            onClick={() =>
              setPromoForm({
                code: "",
                discountPercent: "15",
                maxUses: "100",
                description: "",
                active: true,
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Tạo mã khuyến mãi
          </button>
        </div>

        <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2 text-xs font-bold uppercase tracking-wide text-muted">
                  <th className="px-3.5 py-2.5">Mã giảm giá</th>
                  <th className="px-3.5 py-2.5">Mức giảm</th>
                  <th className="px-3.5 py-2.5">Lượt sử dụng</th>
                  <th className="px-3.5 py-2.5">Mô tả</th>
                  <th className="px-3.5 py-2.5">Trạng thái</th>
                  <th className="sticky right-0 z-10 bg-surface-2 px-3.5 py-2.5 text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {promos.map((promo) => {
                  const ratio = Math.min(100, Math.round((promo.uses / Math.max(1, promo.maxUses)) * 100));
                  return (
                    <tr key={promo.code} className="group/row hover:bg-surface-2/40">
                      <td className="px-3.5 py-2.5 font-mono font-bold text-brand-strong whitespace-nowrap">
                        {promo.code}
                      </td>
                      <td className="px-3.5 py-2.5 font-bold tabular-nums whitespace-nowrap">
                        -{promo.discountPercent}%
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="w-32">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold tabular-nums">
                              {promo.uses}/{promo.maxUses}
                            </span>
                            <span className="text-muted">{ratio}%</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[260px] px-3.5 py-2.5 text-xs text-muted">
                        <span className="line-clamp-2">{promo.description ?? "—"}</span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <StatusBadge tone={promo.active ? "success" : "neutral"}>
                          {promo.active ? "Đang chạy" : "Tạm ngưng"}
                        </StatusBadge>
                      </td>
                      <td className="sticky right-0 z-10 bg-surface px-3.5 py-2.5 text-right whitespace-nowrap transition-colors group-hover/row:bg-surface-2">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPromoForm({
                                code: promo.code,
                                discountPercent: String(promo.discountPercent),
                                maxUses: String(promo.maxUses),
                                description: promo.description ?? "",
                                active: promo.active,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-surface-2"
                          >
                            <Pencil className="size-3.5" /> Sửa
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleTogglePromo(promo.code)}
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-50",
                              promo.active
                                ? "border-danger/35 text-danger hover:bg-danger/10"
                                : "border-brand/35 text-brand-strong hover:bg-brand-soft",
                            )}
                          >
                            <Power className="size-3.5" />
                            {promo.active ? "Tắt" : "Bật"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Edit Plan Modal */}
      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditingPlan(null)}
        >
          <form
            onSubmit={handleSavePlan}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-base font-bold">Chỉnh sửa gói: {editingPlan.name}</h2>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                aria-label="Đóng"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-muted">Tên gói *</label>
                <input
                  required
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-muted">Mô tả ngắn</label>
                <input
                  value={editingPlan.tagline}
                  onChange={(e) => setEditingPlan({ ...editingPlan, tagline: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Giá bán (VND)</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={editingPlan.price}
                  onChange={(e) => setEditingPlan({ ...editingPlan, price: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Chu kỳ / Thời hạn</label>
                <input
                  value={editingPlan.period}
                  onChange={(e) => setEditingPlan({ ...editingPlan, period: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Nhãn nổi bật (tuỳ chọn)</label>
                <input
                  value={editingPlan.badge}
                  onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                  placeholder="VD: Phổ biến nhất"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <div className="flex flex-col justify-center gap-2 pt-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={editingPlan.active}
                    onChange={(e) => setEditingPlan({ ...editingPlan, active: e.target.checked })}
                    className="size-4 accent-[var(--brand)]"
                  />
                  Đang mở bán trên /bang-gia
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={editingPlan.appliesToListing}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, appliesToListing: e.target.checked })
                    }
                    className="size-4 accent-[var(--brand)]"
                  />
                  Áp dụng nâng cấp VIP cho tin đăng
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-muted">
                  Danh sách quyền lợi (mỗi dòng 1 quyền lợi)
                </label>
                <textarea
                  rows={5}
                  value={editingPlan.featuresText}
                  onChange={(e) => setEditingPlan({ ...editingPlan, featuresText: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-border bg-surface p-3 text-xs leading-relaxed"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border bg-surface-2/40 px-6 py-4">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="h-9 rounded-xl border border-border bg-surface px-4 text-xs font-semibold"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
              >
                <Save className="size-3.5" /> Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Save Promo Modal */}
      {promoForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setPromoForm(null)}
        >
          <form
            onSubmit={handleSavePromo}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-base font-bold">Thiết lập Mã khuyến mãi</h2>
              <button
                type="button"
                onClick={() => setPromoForm(null)}
                aria-label="Đóng"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-muted">Mã code (in hoa, không dấu) *</label>
                <input
                  required
                  value={promoForm.code}
                  onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
                  placeholder="VD: TET2027"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 font-mono text-sm uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted">Giảm giá (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={promoForm.discountPercent}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, discountPercent: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted">Lượt dùng tối đa</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={promoForm.maxUses}
                    onChange={(e) => setPromoForm({ ...promoForm, maxUses: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted">Mô tả chương trình</label>
                <input
                  value={promoForm.description}
                  onChange={(e) => setPromoForm({ ...promoForm, description: e.target.value })}
                  placeholder="Áp dụng cho gói VIP Nổi bật & Kim Cương"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={promoForm.active}
                  onChange={(e) => setPromoForm({ ...promoForm, active: e.target.checked })}
                  className="size-4 accent-[var(--brand)]"
                />
                Kích hoạt sử dụng ngay
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-border bg-surface-2/40 px-6 py-4">
              <button
                type="button"
                onClick={() => setPromoForm(null)}
                className="h-9 rounded-xl border border-border bg-surface px-4 text-xs font-semibold"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="h-9 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
              >
                Lưu mã KM
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
