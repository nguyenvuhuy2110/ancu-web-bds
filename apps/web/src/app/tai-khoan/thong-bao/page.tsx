import type { Metadata } from "next";
import { Suspense } from "react";
import { getUserNotifications } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { NotificationsClient } from "./notifications-client";

export const metadata: Metadata = {
  title: "Thông báo",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="h-[440px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  const user = await requireUser("/tai-khoan/thong-bao");
  const notifications = await getUserNotifications(user.id);
  return <NotificationsClient notifications={notifications} />;
}
