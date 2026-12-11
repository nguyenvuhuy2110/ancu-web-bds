import type { Metadata } from "next";
import { Suspense } from "react";
import { getUserOrders } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { BillingClient } from "./billing-client";

export const metadata: Metadata = {
  title: "Lịch sử thanh toán",
};

export default function AccountBillingPage() {
  return (
    <Suspense fallback={<div className="h-[440px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
      <BillingContent />
    </Suspense>
  );
}

async function BillingContent() {
  const user = await requireUser("/tai-khoan/thanh-toan");
  const orders = await getUserOrders(user);
  return <BillingClient orders={orders} user={user} />;
}
