"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Calculator, CheckCircle2, Compass, Loader2, Send, Sparkles, TrendingUp, X } from "lucide-react";
import type { AssistantReply } from "@/app/api/ai/assistant/route";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  isErrorFallback?: boolean;
  payload?: Omit<AssistantReply, "text">;
}

const STARTERS_VI = [
  "Căn hộ 2PN Thủ Đức hoặc Quận 7 dưới 13 tỷ",
  "Thuế phí sang tên căn 10 tỷ bao nhiêu?",
  "Sinh năm 1990 nam hợp hướng nhà nào?",
  "Vay 5 tỷ trong 20 năm mỗi tháng trả bao nhiêu?",
];

const STARTERS_EN: { label: string; query: string }[] = [
  {
    label: "2BR condos in Thu Duc or District 7 under 13B",
    query: "Căn hộ 2PN Thủ Đức hoặc Quận 7 dưới 13 tỷ",
  },
  {
    label: "Transfer taxes on a 10B VND property?",
    query: "Thuế phí sang tên căn 10 tỷ bao nhiêu?",
  },
  {
    label: "Best home orientation for 1990 birth year?",
    query: "Sinh năm 1990 nam hợp hướng nhà nào?",
  },
  {
    label: "Monthly payment on a 5B VND 20-year loan?",
    query: "Vay 5 tỷ trong 20 năm mỗi tháng trả bao nhiêu?",
  },
];

export function AiAssistant() {
  const { locale } = useLocale();
  const pathname = usePathname();
  const isVi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Xin chào! Mình là cố vấn BĐS AI của AnCư. Bạn muốn tìm nhà theo nhu cầu, xem mặt bằng giá khu vực, tính trả góp hay hỏi pháp lý?",
      payload: { followUps: STARTERS_VI },
    },
  ]);
  const listRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);

  // Ẩn nút nổi Trợ lý AI trên /tin-nhan vì hộp thư đã có trợ lý tích hợp & nút gửi ở góc phải dưới
  if (pathname?.startsWith("/tin-nhan")) {
    return null;
  }

  async function ask(question: string, displayQuestion?: string) {
    const q = question.trim();
    if (!q || loading) return;
    setInput("");
    const userMsg: ChatMessage = {
      id: `u-${++seqRef.current}`,
      role: "user",
      text: (displayQuestion ?? q).trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    requestAnimationFrame(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }));

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q }),
      });
      const data = (await res.json()) as AssistantReply;
      const { text, ...payload } = data;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${++seqRef.current}`,
          role: "assistant",
          text:
            text ??
            (isVi
              ? "Mình đã tổng hợp thông tin cho bạn:"
              : "Here is a summary based on verified market data:"),
          payload,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${++seqRef.current}`,
          role: "assistant",
          isErrorFallback: true,
          text: isVi
            ? "Hiện kết nối tạm gián đoạn, bạn vui lòng thử lại sau giây lát nhé."
            : "Connection interrupted temporarily. Please try again in a moment.",
          payload: { followUps: STARTERS_VI.slice(0, 2) },
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 60);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={isVi ? "Mở Trợ lý AI tư vấn bất động sản" : "Open AI Real Estate Concierge"}
          className="fixed bottom-36 right-4 z-30 inline-flex size-12 items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white shadow-float transition hover:scale-105 hover:bg-brand-strong md:bottom-6 md:right-6 md:size-auto md:px-4 md:py-3"
        >
          <Sparkles className="size-5 md:size-4" aria-hidden />
          <span className="hidden md:inline">{isVi ? "Trợ lý AI" : "AI Concierge"}</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={isVi ? "Trợ lý AI AnCư" : "AnCư AI Concierge"}
          className="fixed bottom-20 right-3 z-50 flex h-[min(580px,calc(100dvh-6.5rem))] w-[min(410px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float md:bottom-6 md:right-6"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-border bg-foreground px-4 py-3 text-background">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-brand text-white">
                <Bot className="size-4" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-bold leading-tight">
                  {isVi ? "Cố vấn AI AnCư" : "AnCư AI Concierge"}
                </p>
                <p className="text-[11px] text-background/70">
                  {isVi
                    ? "Tìm nhà · Định giá · Vay vốn · Pháp lý"
                    : "Search · Valuation · Mortgage · Legal"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isVi ? "Thu gọn Trợ lý AI" : "Minimize AI Concierge"}
              className="grid size-8 place-items-center rounded-full hover:bg-background/15"
            >
              <X className="size-4" />
            </button>
          </header>

          {/* Messages */}
          <div
            ref={listRef}
            className="flex-1 space-y-4 overflow-y-auto p-4 text-sm [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border"
          >
            {messages.map((m) => {
              const isWelcome = m.id === "welcome";
              const msgText = isWelcome
                ? isVi
                  ? m.text
                  : "Hello! I'm AnCư's AI Real Estate Concierge. Ask me to find homes, check district benchmarks, calculate mortgage payments, or estimate transfer taxes."
                : m.text;

              return (
                <div key={m.id} className={cn("space-y-2.5", m.role === "user" && "flex justify-end")}>
                  <div
                    className={cn(
                      "max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed",
                      m.role === "user" ? "bg-brand text-white" : "bg-surface-2 text-foreground",
                    )}
                  >
                    {msgText}
                  </div>

                {/* Generative UI: Thẻ tin bất động sản */}
                {m.payload?.listings && m.payload.listings.length > 0 && (
                  <div className="space-y-2">
                    {m.payload.listings.map((l) => (
                      <Link
                        key={l.id}
                        href={`/bat-dong-san/${l.slug}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 rounded-2xl border border-border bg-background p-2.5 transition hover:border-brand"
                      >
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                          <Image src={l.image} alt="" fill sizes="56px" className="object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-brand-strong">{l.priceLabel}</p>
                          <p className="line-clamp-1 text-xs font-semibold">{l.title}</p>
                          <p className="text-[11px] text-muted">
                            {l.area} m² · {l.district}, {l.city}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                {/* Generative UI: Mặt bằng giá thị trường */}
                {m.payload?.marketStats && (
                  <div className="space-y-2 rounded-2xl border border-border bg-background p-3">
                    {m.payload.marketStats.map((s) => (
                      <div key={s.district} className="flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold">{s.district}</p>
                          <p className="text-[11px] text-muted">
                            {isVi
                              ? `Thuê TB ${s.rentalYield.toLocaleString("vi-VN")}%/năm`
                              : `Avg yield ${s.rentalYield.toLocaleString("en-US")}%/yr`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-brand-strong">
                            {isVi ? `${s.avgPerM2} tr/m²` : `${s.avgPerM2}M VND/m²`}
                          </p>
                          <p className="inline-flex items-center gap-0.5 text-[11px] text-brand">
                            <TrendingUp className="size-3" /> +{s.yoyPercent.toLocaleString(isVi ? "vi-VN" : "en-US")}%
                          </p>
                        </div>
                      </div>
                    ))}
                    <Link
                      href="/thi-truong"
                      onClick={() => setOpen(false)}
                      className="block border-t border-border pt-2 text-center text-xs font-semibold text-brand hover:underline"
                    >
                      {isVi ? "Mở biểu đồ thị trường đầy đủ →" : "Open full market intelligence →"}
                    </Link>
                  </div>
                )}

                {/* Generative UI: Bảng tính khoản vay */}
                {m.payload?.loanCalc && (
                  <div className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-3.5 text-xs">
                    <p className="text-muted">
                      {isVi
                        ? `Trả hàng tháng (${m.payload.loanCalc.years} năm · ${m.payload.loanCalc.rate}%/năm)`
                        : `Monthly payment (${m.payload.loanCalc.years} yrs · ${m.payload.loanCalc.rate}%/yr)`}
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-brand-strong">{m.payload.loanCalc.monthlyPayment}</p>
                    <div className="mt-2 flex justify-between border-t border-border/60 pt-2 text-muted">
                      <span>
                        {isVi ? "Số tiền vay:" : "Loan amount:"}{" "}
                        <strong className="text-foreground">{m.payload.loanCalc.loanAmount}</strong>
                      </span>
                      <span>
                        {isVi ? "Tổng lãi:" : "Total interest:"}{" "}
                        <strong className="text-foreground">{m.payload.loanCalc.totalInterest}</strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Generative UI: Bảng tính thuế phí sang tên */}
                {m.payload?.transferTax && (
                  <div className="space-y-2 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3.5 text-xs">
                    <p className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
                      <Calculator className="size-3.5" />{" "}
                      {isVi
                        ? `Thuế phí sang tên (${m.payload.transferTax.priceLabel})`
                        : `Transfer taxes & fees (${m.payload.transferTax.priceLabel})`}
                    </p>
                    <div className="space-y-1 text-muted">
                      <div className="flex justify-between">
                        <span>{isVi ? "Lệ phí trước bạ (0,5%)" : "Registration fee (0.5%)"}</span>
                        <strong className="text-foreground">{m.payload.transferTax.registrationFee}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>{isVi ? "Công chứng & Thẩm định" : "Notary & Appraisal"}</span>
                        <strong className="text-foreground">{m.payload.transferTax.notaryAndAppraisal}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>{isVi ? "Thuế TNCN bên bán (2%)" : "Seller PIT (2%)"}</span>
                        <strong className="text-foreground">{m.payload.transferTax.sellerPit}</strong>
                      </div>
                      <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold text-brand-strong">
                        <span>{isVi ? "Tổng vốn mua trọn gói" : "Total buyer cash needed"}</span>
                        <span>{m.payload.transferTax.buyerCashNeeded}</span>
                      </div>
                    </div>
                    <Link
                      href="/cong-cu?tab=finance"
                      onClick={() => setOpen(false)}
                      className="block pt-1 text-center font-semibold text-brand hover:underline"
                    >
                      {isVi
                        ? "Mô phỏng dòng tiền & ROI 5 năm →"
                        : "Run 5-year cashflow & ROI simulator →"}
                    </Link>
                  </div>
                )}

                {/* Generative UI: Phong thủy Bát Trạch */}
                {m.payload?.fengShui && (
                  <div className="space-y-2 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3.5 text-xs">
                    <p className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
                      <Compass className="size-3.5" />{" "}
                      {isVi
                        ? `Cung ${m.payload.fengShui.trigram} (${m.payload.fengShui.element}) · ${m.payload.fengShui.group}`
                        : `Trigram ${m.payload.fengShui.trigram} (${m.payload.fengShui.element}) · ${m.payload.fengShui.group}`}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {m.payload.fengShui.goodDirections.map((d) => (
                        <div key={d.direction} className="rounded-xl bg-surface px-2.5 py-1.5">
                          <span className="font-bold text-foreground">{d.direction}</span>
                          <span className="ml-1 text-[11px] text-brand-strong">· {d.star}</span>
                        </div>
                      ))}
                    </div>
                    <Link
                      href="/cong-cu?tab=fengshui"
                      onClick={() => setOpen(false)}
                      className="block pt-1 text-center font-semibold text-brand hover:underline"
                    >
                      {isVi
                        ? "Mở bảng tra cứu Phong thủy đầy đủ →"
                        : "Open full Feng Shui lookup →"}
                    </Link>
                  </div>
                )}

                {/* Generative UI: Checklist pháp lý */}
                {m.payload?.legalChecklist && (
                  <ul className="space-y-2 rounded-2xl border border-border bg-background p-3 text-xs">
                    {m.payload.legalChecklist.map((item) => (
                      <li key={item} className="flex items-start gap-2 leading-snug">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Gợi ý câu hỏi tiếp theo */}
                {(isWelcome || m.isErrorFallback) && !isVi ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(m.isErrorFallback ? STARTERS_EN.slice(0, 2) : STARTERS_EN).map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => ask(s.query, s.label)}
                        className="rounded-full border border-border bg-background px-3 py-1 text-left text-xs text-muted transition hover:border-brand hover:text-foreground"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  m.payload?.followUps &&
                  m.payload.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.payload.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => ask(f)}
                          className="rounded-full border border-border bg-background px-3 py-1 text-left text-xs text-muted transition hover:border-brand hover:text-foreground"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )
                )}
              </div>
            );
            })}

            {loading && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin text-brand" />{" "}
                {isVi ? "AI đang phân tích dữ liệu…" : "AI is analyzing market data…"}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex items-center gap-2 border-t border-border bg-surface p-3"
          >
            <input
              name="assistantMessage"
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isVi
                  ? "Hỏi tìm nhà, giá khu vực, khoản vay…"
                  : "Ask about homes, district prices, mortgages…"
              }
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={isVi ? "Gửi câu hỏi" : "Send question"}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-strong disabled:opacity-50"
            >
              <Send className="size-4" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
