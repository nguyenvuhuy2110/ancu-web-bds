import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/authz";
import { getAllListings, getConversations } from "@/lib/queries";
import { readStore, type ConversationRecord } from "@/lib/store";
import { InboxView } from "./inbox-view";

export const metadata: Metadata = {
  title: "Hộp thư trực tiếp với Môi giới",
  description: "Nhắn tin trực tiếp với môi giới & Trợ lý AI 24/7 cho từng bất động sản trên AnCư.",
  robots: { index: false },
};

export default function InboxPage({ searchParams }: PageProps<"/tin-nhan">) {
  return (
    <div className="container-page py-8">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hộp thư trực tiếp</h1>
      <p className="mt-1 text-sm text-muted">
        Trao đổi ngay với chủ tin / môi giới phụ trách. Trợ lý Môi giới AI 24/7 tự động giải đáp pháp lý, giá và lịch xem nhà tức thì.
      </p>
      <Suspense fallback={<div className="mt-6 h-[560px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
        <InboxLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function normalizeListingImage(conv: ConversationRecord, imageByListingId: Map<string, string>): string {
  const freshCover = imageByListingId.get(conv.listingId);
  if (freshCover) return freshCover;
  if (conv.listingId === "1001" && conv.listingImage === "/images/listings/apt-living.jpg") {
    return "/images/units/1001/01-exterior.jpg";
  }
  return conv.listingImage;
}

async function InboxLoader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser("/tin-nhan");
  const [sp, allConversations, allListings] = await Promise.all([
    searchParams,
    getConversations(),
    getAllListings(),
  ]);
  const listingSlug = Array.isArray(sp.listing) ? sp.listing[0] : sp.listing;

  const imageByListingId = new Map<string, string>();
  for (const l of allListings) {
    if (l.images[0]) imageByListingId.set(l.id, l.images[0]);
  }

  // Không mặc định buyerId bị thiếu thành "usr-buyer" để tránh lộ hội thoại mồ côi sang tài khoản demo.
  // Đồng thời loại bỏ hội thoại tự nhắn với chính mình (buyerId === agentId) cho tài khoản thường/môi giới.
  const visible =
    user.role === "admin"
      ? allConversations
      : allConversations.filter((c) => {
          const buyerId = c.buyerId?.trim();
          const isSelfThread = Boolean(buyerId && buyerId === c.agentId);
          if (isSelfThread) return false;
          return c.agentId === user.id || (Boolean(buyerId) && buyerId === user.id);
        });

  const conversations: ConversationRecord[] = visible.map((c) => ({
    ...c,
    listingImage: normalizeListingImage(c, imageByListingId),
  }));

  const participantIds = new Set<string>();
  for (const c of visible) {
    const buyerId = c.buyerId?.trim();
    if (buyerId) participantIds.add(buyerId);
    if (c.agentId) participantIds.add(c.agentId);
  }

  const buyerNames: Record<string, string> = {};
  if (participantIds.size > 0) {
    const storeUsers = readStore().users;
    for (const u of storeUsers) {
      if (participantIds.has(u.id)) {
        buyerNames[u.id] = u.name;
      }
    }
  }

  const canToggleAi = user.role === "admin" || user.role === "agent";

  return (
    <InboxView
      initialConversations={conversations}
      buyerNames={buyerNames}
      startListingSlug={listingSlug}
      currentUserId={user.id}
      isAdmin={user.role === "admin"}
      canToggleAi={canToggleAi}
    />
  );
}
