import { Suspense } from "react";
import { getUserProfileData } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { ProfileClient } from "./profile-client";

export default function AccountProfilePage() {
  return (
    <Suspense fallback={<div className="h-[520px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  const user = await requireUser("/tai-khoan");
  const bundle = await getUserProfileData(user);
  return <ProfileClient bundle={bundle} />;
}
