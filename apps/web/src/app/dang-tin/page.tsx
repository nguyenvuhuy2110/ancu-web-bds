import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/authz";
import { getAllProjects } from "@/lib/queries";
import { PostListingForm } from "./post-listing-form";

export const metadata: Metadata = {
  title: "Đăng tin bất động sản · Studio Kiến trúc 2D/3D",
  description:
    "Đăng tin bán, cho thuê nhà đất chuẩn PropTech với mặt bằng CAD 2D, mô hình nội thất 3D, định vị vệ tinh GIS và AI viết mô tả.",
  robots: { index: false },
};

export default function PostListingPage() {
  return (
    <div className="container-page max-w-7xl py-8 sm:py-10">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-strong">
          Studio đăng tin AnCư · CAD 2D · Nội thất 3D · GIS Vệ tinh
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Đăng tin bất động sản
        </h1>
        <p className="mt-2 text-sm text-muted sm:text-base">
          Nhập thông số công năng, gắn nhãn từng phòng và định vị lô đất vệ tinh — hệ thống tự động dựng mặt bằng CAD 2D, mô hình nội thất 3D WebGL và chấm điểm AI duyệt hiển thị ngay.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)]">
            <div className="h-[640px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
            <div className="h-[520px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
          </div>
        }
      >
        <PostListingAuthGate />
      </Suspense>
    </div>
  );
}

async function PostListingAuthGate() {
  await requireUser("/dang-tin");
  const projects = await getAllProjects();
  return <PostListingForm projects={projects} />;
}
