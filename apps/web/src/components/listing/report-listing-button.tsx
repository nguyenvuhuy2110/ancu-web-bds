"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Flag, Loader2, X } from "lucide-react";
import { reportListingAction } from "@/lib/actions";

const REASONS = [
  "Giá đăng ảo / chênh lệch lớn so với thực tế",
  "Hình ảnh không đúng bất động sản hoặc lấy ảnh dự án khác",
  "Bất động sản đã bán hoặc đã cho thuê",
  "Thông tin pháp lý / địa chỉ không chính xác",
];

export function ReportListingButton({
  listingId,
  listingSlug,
  listingTitle,
}: {
  listingId: string;
  listingSlug: string;
  listingTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const res = await reportListingAction({
          listingId,
          listingSlug,
          listingTitle,
          reason,
          detail,
        });
        if (res.ok) {
          setSubmittedId(res.reportId);
        } else {
          setError(res.error ?? "Không thể gửi báo cáo vi phạm lúc này. Vui lòng thử lại.");
        }
      } catch {
        setError("Kết nối tạm gián đoạn. Vui lòng thử lại sau giây lát.");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSubmittedId(null);
          setError(null);
          setOpen(true);
        }}
        data-print-hide
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-danger"
      >
        <Flag className="size-3.5" /> Báo cáo tin sai sự thật
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Báo cáo tin đăng sai sự thật"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-float"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Báo cáo tin sai sự thật</h3>
                <p className="mt-1 text-xs text-muted">
                  Đội ngũ kiểm duyệt AnCư sẽ rà soát và xử lý trong vòng 4–24 giờ làm việc.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng hộp thoại báo cáo"
                className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            {submittedId ? (
              <div className="mt-5 space-y-4 rounded-2xl border border-brand/30 bg-brand-soft/60 p-4 text-sm text-brand-strong">
                <p className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="size-5 shrink-0" /> Đã tiếp nhận phản ánh ({submittedId})
                </p>
                <p className="text-xs opacity-90">
                  Cảm ơn bạn đã góp phần làm sạch thị trường bất động sản. Phản ánh đã chuyển tới bộ phận Kiểm duyệt AnCư để rà soát trong vòng 4–24 giờ làm việc.
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-10 w-full rounded-full bg-brand text-xs font-semibold text-white"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-5 space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{error}</span>
                  </div>
                )}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold uppercase tracking-wider text-muted">Chọn lý do</legend>
                  {REASONS.map((r) => (
                    <label
                      key={r}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-sm hover:bg-surface-2/60"
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        value={r}
                        checked={reason === r}
                        onChange={() => setReason(r)}
                        className="mt-0.5 accent-[var(--brand)]"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </fieldset>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Mô tả thêm (tuỳ chọn)</span>
                  <textarea
                    rows={2}
                    value={detail}
                    onChange={(e) => setDetail(e.target.value)}
                    placeholder="VD: Đã gọi chủ tin nhưng báo căn này không còn..."
                    className="w-full rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-brand"
                  />
                </label>

                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-danger text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                >
                  {pending ? <Loader2 className="size-4 animate-spin" /> : <Flag className="size-4" />}
                  Gửi báo cáo vi phạm
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
