import type { Metadata } from "next";
import { Suspense } from "react";
import { getUserSyncedData } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { SettingsClient } from "./settings-client";

export const metadata: Metadata = {
  title: "Cài đặt & Quyền riêng tư",
};

export default function AccountSettingsPage() {
  return (
    <Suspense fallback={<div className="h-[460px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const user = await requireUser("/tai-khoan/cai-dat");
  const syncedData = await getUserSyncedData(user.id);
  const prefs = syncedData.notificationPrefs ?? {
    lead: true,
    moderation: true,
    price: true,
    system: true,
  };
  return <SettingsClient initialPrefs={prefs} userName={user.name} />;
}
