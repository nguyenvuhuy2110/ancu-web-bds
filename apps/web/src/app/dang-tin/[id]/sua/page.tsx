import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getEditableListingById } from "@/lib/account-queries";
import { requireUser } from "@/lib/authz";
import { getAllProjects } from "@/lib/queries";
import { EditListingForm } from "./edit-listing-form";

export const metadata: Metadata = {
  title: "Chỉnh sửa tin đăng · Studio Kiến trúc 2D/3D",
  robots: { index: false },
};

export default function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="container-page max-w-7xl py-8 sm:py-10">
      <Link
        href="/tai-khoan/tin-cua-toi"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-brand-strong"
      >
        <ArrowLeft className="size-4" /> Quay lại Tin của tôi
      </Link>

      <Suspense
        fallback={
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)]">
            <div className="h-[640px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
            <div className="h-[520px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
          </div>
        }
      >
        <EditListingLoader params={params} />
      </Suspense>
    </div>
  );
}

async function EditListingLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/dang-tin/${encodeURIComponent(id)}/sua`);
  const [result, projects] = await Promise.all([
    getEditableListingById(id, user),
    getAllProjects(),
  ]);

  if (result.status === "not_found") {
    notFound();
  }
  if (result.status === "forbidden") {
    redirect("/forbidden");
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-mono font-semibold">Mã tin #{result.listing.id}</span>
        <span>·</span>
        <span>
          Trạng thái hiện tại:{" "}
          <strong className="text-foreground">
            {result.listing.moderationStatus === "active"
              ? "Đang hiển thị"
              : result.listing.moderationStatus === "pending"
                ? "Chờ duyệt"
                : result.listing.moderationStatus === "rejected"
                  ? "Bị từ chối"
                  : "Nháp / Đang ẩn"}
          </strong>
        </span>
      </div>
      <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Chỉnh sửa tin đăng</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Cập nhật công năng kiến trúc, mặt bằng CAD 2D/3D, ảnh gắn kết từng phòng và định vị vệ tinh GIS. Bạn có thể lưu nháp hoặc gửi kiểm duyệt lại ngay.
      </p>
      <EditListingForm listing={result.listing} projects={projects} />
    </div>
  );
}
