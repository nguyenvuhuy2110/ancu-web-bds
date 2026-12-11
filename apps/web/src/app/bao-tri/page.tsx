import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CheckCircle2, Mail, Phone, ShieldCheck, Wrench } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { readStore } from "@/lib/store";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { maintenanceMode } = readStore().settings;
  return {
    title: maintenanceMode ? "Hệ thống đang bảo trì" : "Trạng thái hệ thống",
    description: maintenanceMode
      ? "Thông báo bảo trì và nâng cấp định kỳ nền tảng bất động sản AnCư."
      : "Theo dõi trạng thái vận hành trực tuyến của nền tảng bất động sản AnCư.",
    robots: { index: false },
  };
}

export default function MaintenancePage() {
  return (
    <div className="container-page max-w-2xl py-16">
      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
        }
      >
        <MaintenanceNoticeContent />
      </Suspense>
    </div>
  );
}

async function MaintenanceNoticeContent() {
  await connection();
  const user = await getCurrentUser();
  const store = readStore();
  const { supportEmail, maintenanceMode } = store.settings;
  const rawHotline = store.settings.hotline?.trim();
  const hotline = !rawHotline || rawHotline === "1900 6868 26" ? "1900 6868" : rawHotline;
  const telHref = `tel:${hotline.replace(/\s+/g, "")}`;

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card sm:p-10">
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
        {maintenanceMode ? <Wrench className="size-8" /> : <CheckCircle2 className="size-8 text-brand" />}
      </div>

      <span className="mt-4 inline-block rounded-full bg-amber-500/15 px-3.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
        {maintenanceMode ? "Chế độ bảo trì đang bật" : "Hệ thống hoạt động bình thường"}
      </span>

      <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
        {maintenanceMode
          ? "Sàn bất động sản AnCư đang bảo trì nâng cấp"
          : "Hệ thống AnCư đã hoàn tất bảo trì"}
      </h1>

      <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted">
        {maintenanceMode
          ? "Đội ngũ kỹ thuật AnCư đang nâng cấp máy chủ và đồng bộ dữ liệu pháp lý. Quý khách cần hỗ trợ giao dịch khẩn cấp vui lòng liên hệ trực tiếp qua tổng đài hoặc email bên dưới."
          : "Mọi tính năng tìm kiếm AI, định giá bất động sản, đăng tin và quản lý tài khoản hiện đang hoạt động ổn định."}
      </p>

      <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
        <a
          href={telHref}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2/50 p-4 transition hover:border-brand"
        >
          <div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
            <Phone className="size-5" />
          </div>
          <div>
            <p className="text-xs text-muted">Hotline hỗ trợ khẩn cấp</p>
            <p className="text-base font-bold text-foreground">{hotline}</p>
          </div>
        </a>

        <a
          href={`mailto:${supportEmail}`}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2/50 p-4 transition hover:border-brand"
        >
          <div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
            <Mail className="size-5" />
          </div>
          <div>
            <p className="text-xs text-muted">Email chăm sóc khách hàng</p>
            <p className="text-base font-bold text-foreground">{supportEmail}</p>
          </div>
        </a>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {user?.role === "admin" ? (
          <Link
            href="/admin/cai-dat"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            Mở Cài đặt Quản trị <ArrowRight className="size-4" />
          </Link>
        ) : (
          <Link
            href="/dang-nhap?next=/admin"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <ShieldCheck className="size-4" /> Đăng nhập Quản trị viên
          </Link>
        )}

        {!maintenanceMode && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold transition hover:bg-surface-2"
          >
            Về trang chủ AnCư
          </Link>
        )}
      </div>
    </div>
  );
}
