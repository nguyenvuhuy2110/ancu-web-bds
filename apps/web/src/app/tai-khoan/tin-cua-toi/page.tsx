import type { Metadata } from "next";
import { Suspense } from "react";
import { getUserListings } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { MyListingsClient } from "./my-listings-client";

export const metadata: Metadata = {
  title: "Tin của tôi",
};

export default function MyListingsPage() {
  return (
    <Suspense fallback={<div className="h-[520px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
      <MyListingsContent />
    </Suspense>
  );
}

async function MyListingsContent() {
  const user = await requireUser("/tai-khoan/tin-cua-toi");
  const listings = await getUserListings(user.id);
  return <MyListingsClient listings={listings} />;
}
