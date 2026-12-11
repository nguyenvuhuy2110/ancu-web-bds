"use client";

import { useState, useSyncExternalStore } from "react";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Send } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";
import { cn } from "@/lib/utils";

const TOPICS = [
  "Hỗ trợ tìm kiếm & tài khoản",
  "Đăng tin & Gói dịch vụ VIP",
  "Xác thực Môi giới (CCHN / eKYC)",
  "Báo cáo vi phạm & Khiếu nại",
  "Yêu cầu dữ liệu cá nhân (NĐ 13/2023)",
  "Hợp tác Chủ đầu tư & Doanh nghiệp",
] as const;

const inputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";
const textareaCls =
  "min-h-[130px] w-full rounded-xl border border-border bg-background p-3.5 text-sm leading-5 outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

interface SubmittedTicket {
  id: string;
  name: string;
  topic: string;
}

export function ContactForm() {
  const hydrated = useHydrated();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<string>(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedTicket | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Vui lòng nhập họ và tên (tối thiểu 2 ký tự).");
      return;
    }
    const cleanPhone = phone.replace(/[\s.-]/g, "");
    if (!/^(0|\+84)\d{8,10}$/.test(cleanPhone)) {
      setError("Số điện thoại chưa đúng định dạng Việt Nam (ví dụ: 0901 234 567).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Vui lòng nhập địa chỉ email hợp lệ để AnCư gửi phản hồi.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Vui lòng mô tả chi tiết yêu cầu của bạn (tối thiểu 10 ký tự).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          topic,
          message: message.trim(),
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Không thể gửi yêu cầu lúc này. Vui lòng thử lại.");
        return;
      }
      setSubmitted({
        id: data.id ?? `LH-${CURRENT_YEAR}`,
        name: name.trim(),
        topic,
      });
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch {
      setError("Kết nối mạng bị gián đoạn. Vui lòng kiểm tra đường truyền và thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-[var(--radius-card)] border border-brand/35 bg-brand-soft/45 p-6 text-center sm:p-10"
      >
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-card">
          <CheckCircle2 className="size-7" />
        </span>
        <h2 className="mt-4 text-xl font-bold tracking-tight">Đã tiếp nhận yêu cầu hỗ trợ!</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-foreground/85">
          Cảm ơn <strong>{submitted.name}</strong>. Yêu cầu thuộc chủ đề{" "}
          <strong>&ldquo;{submitted.topic}&rdquo;</strong> đã được chuyển đến bộ phận phụ trách của AnCư.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-surface px-4 py-1.5 text-xs font-semibold text-brand-strong">
          Mã hồ sơ: <span className="font-mono">{submitted.id}</span>
        </div>
        <p className="mt-3 text-xs text-muted">Thời gian phản hồi dự kiến: 2 – 4 giờ làm việc qua email hoặc điện thoại.</p>
        <div className="mt-6">
          <button
            type="button"
            onClick={() => setSubmitted(null)}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
          >
            <RotateCcw className="size-4" /> Gửi thêm yêu cầu khác
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
    >
      <div>
        <h2 className="text-xl font-bold tracking-tight">Gửi tin nhắn cho AnCư</h2>
        <p className="mt-1 text-sm text-muted">
          Mọi yêu cầu được lưu vào hệ thống hỗ trợ và phân công xử lý minh bạch.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className="block text-sm font-medium">
            Họ và tên <span className="text-danger">*</span>
          </label>
          <div suppressHydrationWarning className="relative">
            {hydrated ? (
              <input
                suppressHydrationWarning
                id="contact-name"
                name="name"
                type="text"
                required
                autoComplete="name"
                data-lpignore="true"
                data-1p-ignore="true"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nguyễn Văn An"
                className={inputCls}
              />
            ) : (
              <div
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-muted/70")}
              >
                Nguyễn Văn An
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-phone" className="block text-sm font-medium">
            Số điện thoại <span className="text-danger">*</span>
          </label>
          <div suppressHydrationWarning className="relative">
            {hydrated ? (
              <input
                suppressHydrationWarning
                id="contact-phone"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                data-lpignore="true"
                data-1p-ignore="true"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901 234 567"
                className={inputCls}
              />
            ) : (
              <div
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-muted/70")}
              >
                0901 234 567
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block text-sm font-medium">
            Địa chỉ Email <span className="text-danger">*</span>
          </label>
          <div suppressHydrationWarning className="relative">
            {hydrated ? (
              <input
                suppressHydrationWarning
                id="contact-email"
                name="email"
                type="email"
                inputMode="email"
                required
                autoComplete="email"
                data-lpignore="true"
                data-1p-ignore="true"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@email.vn"
                className={inputCls}
              />
            ) : (
              <div
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-muted/70")}
              >
                ban@email.vn
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-topic" className="block text-sm font-medium">
            Chủ đề hỗ trợ <span className="text-danger">*</span>
          </label>
          <div suppressHydrationWarning className="relative">
            {hydrated ? (
              <select
                suppressHydrationWarning
                id="contact-topic"
                name="topic"
                data-lpignore="true"
                data-1p-ignore="true"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className={inputCls}
              >
                {TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <div
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-foreground")}
              >
                {topic}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="block text-sm font-medium">
          Nội dung chi tiết <span className="text-danger">*</span>
        </label>
        <div suppressHydrationWarning className="relative">
          {hydrated ? (
            <textarea
              suppressHydrationWarning
              id="contact-message"
              name="message"
              required
              rows={5}
              data-lpignore="true"
              data-1p-ignore="true"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mô tả cụ thể vấn đề bạn gặp phải, mã tin đăng hoặc mã đơn hàng (nếu có)..."
              className={textareaCls}
            />
          ) : (
            <div aria-hidden="true" className={cn(textareaCls, "text-muted/70")}>
              Mô tả cụ thể vấn đề bạn gặp phải, mã tin đăng hoặc mã đơn hàng (nếu có)...
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <p className="text-xs text-muted">
          Thông tin của bạn được bảo mật theo Nghị định 13/2023/NĐ-CP và chỉ dùng để xử lý yêu cầu này.
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Đang gửi...
            </>
          ) : (
            <>
              <Send className="size-4" /> Gửi yêu cầu hỗ trợ
            </>
          )}
        </button>
      </div>
    </form>
  );
}
