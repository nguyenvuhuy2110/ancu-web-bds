"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, Bot, Loader2, MessageSquare, Send, Sparkles, UserRound } from "lucide-react";
import { sendChatMessageAction, startConversationAction, toggleAiAutoReplyAction } from "@/lib/chat-actions";
import type { ConversationRecord } from "@/lib/store";
import { cn } from "@/lib/utils";

const BUYER_QUICK_QUESTIONS = [
  "Căn này hiện còn giao dịch không ạ?",
  "Sổ hồng sẵn sàng công chứng chưa?",
  "Cuối tuần này mình qua xem nhà được không?",
  "Giá có thương lượng & hỗ trợ vay không?",
];

const AGENT_QUICK_REPLIES = [
  "Chào anh/chị, căn này hiện vẫn còn giao dịch ạ.",
  "Mình gửi anh/chị thêm thông tin sổ hồng và mặt bằng nhé.",
  "Anh/chị tiện qua xem nhà thực tế vào khung giờ nào ạ?",
  "Giá còn thương lượng trực tiếp và hỗ trợ vay ngân hàng ạ.",
];

export function InboxView({
  initialConversations,
  buyerNames = {},
  startListingSlug,
  currentUserId,
  isAdmin = false,
  canToggleAi = false,
}: {
  initialConversations: ConversationRecord[];
  buyerNames?: Record<string, string>;
  startListingSlug?: string;
  currentUserId?: string;
  isAdmin?: boolean;
  canToggleAi?: boolean;
}) {
  const [conversations, setConversations] = useState<ConversationRecord[]>(initialConversations);
  const [activeId, setActiveId] = useState<string>(initialConversations[0]?.id ?? "");
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const startedRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Nếu người dùng bấm "Nhắn tin trực tiếp" từ một tin đăng cụ thể -> tự mở/tạo hội thoại riêng
  useEffect(() => {
    if (!startListingSlug || startedRef.current === startListingSlug) return;
    startedRef.current = startListingSlug;
    startConversationAction(startListingSlug)
      .then((conv) => {
        if (!conv) return;
        // Không tự mở hội thoại với chính mình nếu môi giới bấm vào tin do chính mình đăng
        if (!isAdmin && conv.buyerId && conv.buyerId === conv.agentId) return;
        setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
        setActiveId(conv.id);
      })
      .catch(() => {});
  }, [startListingSlug, isAdmin]);

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];
  const isAgentViewer = Boolean(active && currentUserId && active.agentId === currentUserId);
  const canToggleActiveAi = active
    ? isAdmin || (canToggleAi && (!currentUserId || active.agentId === currentUserId)) || active.agentId === currentUserId
    : false;

  function resolveCounterparty(conv: ConversationRecord): { name: string; roleTag?: string } {
    const viewerIsBroker = Boolean(currentUserId && conv.agentId === currentUserId);
    if (viewerIsBroker) {
      const buyerLabel = (conv.buyerId && buyerNames[conv.buyerId]) || "Khách hàng quan tâm";
      return { name: buyerLabel, roleTag: "Khách hỏi tin" };
    }
    if (isAdmin && conv.buyerId) {
      const buyerLabel = buyerNames[conv.buyerId] || conv.buyerId;
      return { name: `${buyerLabel} ↔ ${conv.agentName}`, roleTag: "Giám sát" };
    }
    return { name: conv.agentName };
  }

  function send(text: string) {
    if (!active || !text.trim() || pending) return;
    const body = text.trim();
    setSendError(null);
    setDraft("");
    startTransition(async () => {
      try {
        const res = await sendChatMessageAction({ conversationId: active.id, body });
        if (res.ok && res.messages) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === active.id ? { ...c, messages: res.messages!, updatedAt: new Date().toISOString() } : c,
            ),
          );
          setTimeout(() => scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
        } else {
          setDraft(body);
          setSendError(res.error ?? "Không thể gửi tin nhắn lúc này. Vui lòng thử lại.");
        }
      } catch {
        setDraft(body);
        setSendError("Kết nối tạm gián đoạn. Tin nhắn chưa được gửi, vui lòng thử lại.");
      }
    });
  }

  const activeCounterparty = active ? resolveCounterparty(active) : null;
  const quickSuggestions = isAgentViewer ? AGENT_QUICK_REPLIES : BUYER_QUICK_QUESTIONS;
  const hasBuyerMessage = active ? active.messages.some((m) => m.sender === "buyer") : false;

  return (
    <div className="mt-6 grid min-h-[600px] overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-card md:h-[640px] md:grid-cols-[300px_minmax(0,1fr)]">
      {/* Cột danh sách hội thoại */}
      <aside className="flex max-h-56 flex-col overflow-hidden border-b border-border md:max-h-none md:border-b-0 md:border-r">
        <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
          Hội thoại ({conversations.length})
        </div>
        <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          {conversations.map((c) => {
            const last = c.messages[c.messages.length - 1];
            const selected = c.id === active?.id;
            const party = resolveCounterparty(c);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setActiveId(c.id);
                  setSendError(null);
                }}
                className={cn(
                  "flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-surface-2/70",
                  selected && "bg-brand-soft/50",
                )}
              >
                <div className="relative size-12 shrink-0 overflow-hidden rounded-xl">
                  <Image src={c.listingImage} alt="" fill sizes="48px" className="object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold">{party.name}</p>
                    <span className="shrink-0 text-xs font-semibold text-brand-strong">{c.listingPrice}</span>
                  </div>
                  <p className="truncate text-xs font-medium text-foreground/85">{c.listingTitle}</p>
                  {last && <p className="mt-0.5 truncate text-xs text-muted">{last.body}</p>}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Cột nội dung chat */}
      {active && activeCounterparty ? (
        <div className="flex min-h-0 flex-col">
          {/* Header tin đăng đang trao đổi */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-2/40 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{activeCounterparty.name}</p>
                {activeCounterparty.roleTag && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                    <UserRound className="size-3" />
                    {activeCounterparty.roleTag}
                  </span>
                )}
              </div>
              <Link
                href={`/bat-dong-san/${active.listingSlug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <span className="max-w-xs truncate sm:max-w-md">{active.listingTitle}</span>
                <ArrowUpRight className="size-3.5 shrink-0" />
              </Link>
            </div>
            {canToggleActiveAi ? (
              <button
                type="button"
                onClick={() => {
                  startTransition(async () => {
                    const res = await toggleAiAutoReplyAction(active.id);
                    if (res.ok) {
                      setConversations((prev) =>
                        prev.map((c) => (c.id === active.id ? { ...c, aiAutoReply: res.enabled } : c)),
                      );
                    }
                  });
                }}
                aria-pressed={active.aiAutoReply}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  active.aiAutoReply
                    ? "border-brand bg-brand-soft text-brand-strong"
                    : "border-border bg-surface text-muted",
                )}
              >
                <Bot className="size-3.5" />
                Trợ lý AI 24/7: {active.aiAutoReply ? "Bật" : "Tắt"}
              </button>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
                  active.aiAutoReply
                    ? "border-brand/40 bg-brand-soft/60 text-brand-strong"
                    : "border-border bg-surface text-muted",
                )}
              >
                <Bot className="size-3.5" />
                Trợ lý AI 24/7: {active.aiAutoReply ? "Đang hỗ trợ" : "Tạm tắt"}
              </span>
            )}
          </header>

          {/* Danh sách tin nhắn */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {isAgentViewer && !hasBuyerMessage && (
              <div className="rounded-xl border border-border/80 bg-surface-2/60 px-3.5 py-2.5 text-xs text-muted">
                Chế độ Môi giới: Bạn đang xem hội thoại với{" "}
                <strong className="text-foreground">{activeCounterparty.name}</strong>. Trợ lý AI của bạn đã gửi lời chào
                mở đầu; bạn có thể nhắn trực tiếp cho khách bên dưới bất cứ lúc nào.
              </div>
            )}
            {active.messages.map((m) => {
              const isAiMessage = m.sender === "ai-agent";
              const mine = isAgentViewer ? m.sender === "agent" || isAiMessage : m.sender === "buyer";
              const senderLabel =
                isAgentViewer && isAiMessage
                  ? "Trợ lý AI của bạn (tự động)"
                  : isAgentViewer && m.sender === "agent"
                    ? "Bạn (Môi giới)"
                    : m.senderName;
              return (
                <div key={m.id} className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    {isAiMessage && <Sparkles className="size-3 text-brand" />}
                    {senderLabel}
                  </span>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed",
                      mine
                        ? isAiMessage
                          ? "border border-brand/25 bg-brand-soft/75 text-foreground"
                          : "bg-brand text-white"
                        : "bg-surface-2 text-foreground",
                    )}
                  >
                    {m.body}
                  </div>
                </div>
              );
            })}
            {pending && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-surface-2 px-3.5 py-2 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin text-brand" /> Đang gửi…
              </div>
            )}
          </div>

          {/* Gợi ý nhanh (wrap gọn, không cắt chữ giữa chừng ở 1440×900 hay mobile) */}
          <div className="flex flex-wrap gap-1.5 border-t border-border/60 px-4 py-2.5">
            {quickSuggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                className="rounded-full border border-border bg-background px-3 py-1 text-left text-xs text-muted transition hover:border-brand hover:text-foreground"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Thông báo lỗi khi gửi tin nhắn thất bại */}
          {sendError && (
            <div
              role="alert"
              className="mx-3 mt-2 flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2 text-xs font-medium text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{sendError}</span>
            </div>
          )}

          {/* Ô nhập tin nhắn */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
            className="flex items-center gap-2 border-t border-border p-3"
          >
            <input
              suppressHydrationWarning
              id="inbox-chat-message"
              name="chatMessage"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isAgentViewer
                  ? "Nhập tin nhắn phản hồi khách hàng về tin đăng này…"
                  : "Nhập tin nhắn hỏi môi giới về căn này…"
              }
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={pending || !draft.trim()}
              aria-label="Gửi tin nhắn"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-strong disabled:opacity-50"
            >
              <Send className="size-4" />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-8 text-center text-muted">
          <MessageSquare className="size-10" />
          <p className="mt-3 text-sm">Chọn một bất động sản và bấm “Nhắn tin trực tiếp” để bắt đầu.</p>
        </div>
      )}
    </div>
  );
}
