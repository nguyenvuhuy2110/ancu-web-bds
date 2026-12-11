import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser, isDemoLoginEnabled } from "@/lib/auth";
import { sanitizeNextPath } from "@/lib/authz";
import { AuthPanel } from "./auth-panel";

export const metadata: Metadata = {
  title: "Đăng nhập & Xác thực tài khoản",
  description: "Đăng nhập AnCư nhanh bằng SĐT OTP, Passkey (Vân tay/Face ID) và xác thực danh tính eKYC.",
  robots: { index: false },
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <div className="container-page max-w-2xl py-10">
      <Suspense fallback={<div className="h-[460px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const rawNext = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const nextPath = sanitizeNextPath(rawNext);
  const demoEnabled = isDemoLoginEnabled();
  return <AuthPanel user={user} nextPath={nextPath} demoEnabled={demoEnabled} />;
}
