"use server";

import { updateTag } from "next/cache";
import { checkActionRateLimit } from "./action-rate-limit";
import { buildAgentAiReply } from "./agent-ai";
import { assertUser } from "./authz";
import { formatListingPrice } from "./format";
import { getListingBySlug } from "./queries";
import { readStore, writeStore, type ChatMessageRecord, type ConversationRecord } from "./store";

const MAX_CHAT_MESSAGE_LENGTH = 2000;

function resolveBuyerId(conv: ConversationRecord & { buyerId?: string }): string {
  return conv.buyerId?.trim() ?? "";
}

export async function startConversationAction(listingSlug: string): Promise<ConversationRecord | null> {
  const user = await assertUser();
  const rl = await checkActionRateLimit("chat-start", 20);
  if (!rl.allowed) return null;

  const listing = await getListingBySlug(listingSlug);
  if (!listing) return null;

  const store = readStore();
  const existing = store.conversations.find((c) => {
    const buyerId = resolveBuyerId(c as ConversationRecord & { buyerId?: string });
    return (
      c.listingSlug === listing.slug &&
      ((Boolean(buyerId) && buyerId === user.id) || c.agentId === user.id)
    );
  });
  if (existing) return existing;

  const now = new Date().toISOString();
  const created: ConversationRecord = {
    id: `conv-${listing.id}-${user.id}`,
    listingId: listing.id,
    listingSlug: listing.slug,
    listingTitle: listing.title,
    listingPrice: formatListingPrice(listing),
    listingImage: listing.images[0],
    buyerId: user.id,
    agentId: listing.agent.id,
    agentName: listing.agent.name,
    aiAutoReply: true,
    updatedAt: now,
    messages: [
      {
        id: `msg-${Date.now()}`,
        sender: "ai-agent",
        senderName: `Trợ lý AI của ${listing.agent.name}`,
        body: `Xin chào! Mình là trợ lý AI 24/7 của ${listing.agent.name}. Bất động sản "${listing.title}" (${formatListingPrice(listing)}, ${listing.area} m²) hiện đang mở giao dịch. Bạn cần hỗ trợ thông tin gì ạ?`,
        createdAt: now,
      },
    ],
  };

  store.conversations = [created, ...store.conversations];
  writeStore(store);
  updateTag("chat");
  return created;
}

export async function sendChatMessageAction(input: {
  conversationId: string;
  body: string;
}): Promise<{ ok: boolean; error?: string; messages?: ChatMessageRecord[] }> {
  const user = await assertUser();
  const rl = await checkActionRateLimit("chat-send", 30);
  if (!rl.allowed) {
    return { ok: false, error: "Bạn đang gửi tin nhắn quá nhanh, vui lòng thử lại sau ít giây." };
  }

  const text = typeof input.body === "string" ? input.body.trim() : "";
  if (!text) return { ok: false };
  if (text.length > MAX_CHAT_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Tin nhắn tối đa ${MAX_CHAT_MESSAGE_LENGTH.toLocaleString("vi-VN")} ký tự.`,
    };
  }

  const store = readStore();
  const conv = store.conversations.find((c) => c.id === input.conversationId);
  if (!conv) return { ok: false };

  const buyerId = resolveBuyerId(conv as ConversationRecord & { buyerId?: string });
  const isParticipant =
    user.role === "admin" || conv.agentId === user.id || (Boolean(buyerId) && buyerId === user.id);
  if (!isParticipant) {
    return { ok: false };
  }

  const isAgentSender = conv.agentId === user.id;
  const now = new Date().toISOString();
  const outgoingMsg: ChatMessageRecord = {
    id: `msg-${isAgentSender ? "a" : "b"}-${Date.now()}`,
    sender: isAgentSender ? "agent" : "buyer",
    senderName: user.name,
    body: text,
    createdAt: now,
  };

  const nextMessages = [...conv.messages, outgoingMsg];

  if (conv.aiAutoReply && !isAgentSender) {
    const listing = await getListingBySlug(conv.listingSlug);
    const aiMsg: ChatMessageRecord = {
      id: `msg-ai-${Date.now() + 1}`,
      sender: "ai-agent",
      senderName: `Trợ lý AI của ${conv.agentName}`,
      body: buildAgentAiReply(text, listing),
      createdAt: new Date(Date.now() + 300).toISOString(),
    };
    nextMessages.push(aiMsg);
  }

  conv.messages = nextMessages;
  conv.updatedAt = new Date().toISOString();
  store.conversations = [conv, ...store.conversations.filter((c) => c.id !== conv.id)];
  writeStore(store);
  updateTag("chat");

  return { ok: true, messages: nextMessages };
}

export async function toggleAiAutoReplyAction(conversationId: string): Promise<{ ok: boolean; enabled: boolean }> {
  const user = await assertUser();
  const store = readStore();
  const conv = store.conversations.find((c) => c.id === conversationId);
  if (!conv) return { ok: false, enabled: false };
  if (user.role !== "admin" && conv.agentId !== user.id) {
    throw new Error("FORBIDDEN");
  }
  conv.aiAutoReply = !conv.aiAutoReply;
  writeStore(store);
  updateTag("chat");
  return { ok: true, enabled: conv.aiAutoReply };
}
