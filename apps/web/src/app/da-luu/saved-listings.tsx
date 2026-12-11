"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, BellOff, Heart, Trash2 } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { useFavorites } from "@/lib/favorites";
import { useSavedSearches } from "@/lib/saved-searches";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};

export function SavedListings({ listings }: { listings: Listing[] }) {
  const { ids: saved } = useFavorites();
  const { items: searches, toggleNotify, remove } = useSavedSearches();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [tab, setTab] = useState<"listings" | "searches">("listings");
  const visibleListings = saved
    .map((id) => listings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));

  if (!hydrated) {
    return (
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Đang tải tin đã lưu">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-80 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setTab("listings")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
            tab === "listings" ? "bg-foreground text-background" : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
          )}
        >
          <Heart className="size-4" /> Tin yêu thích ({visibleListings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("searches")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
            tab === "searches" ? "bg-foreground text-background" : "bg-surface text-muted hover:bg-surface-2 hover:text-foreground",
          )}
        >
          <Bell className="size-4" /> Tìm kiếm đã lưu ({searches.length})
        </button>
      </div>

      {tab === "listings" && (
        <>
          {visibleListings.length === 0 ? (
            <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border px-6 py-20 text-center">
              <Heart className="size-10 text-muted" />
              <h2 className="mt-4 text-lg font-semibold">Bạn chưa lưu tin nào</h2>
              <p className="mt-1 text-sm text-muted">Nhấn biểu tượng trái tim trên tin đăng để lưu lại và so sánh sau.</p>
              <Link href="/tim-kiem" className="mt-6 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">
                Khám phá tin đăng
              </Link>
            </div>
          ) : (
            <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleListings.map((listing, idx) => (
                <div key={listing.id} className="flex h-full flex-col [&>*]:h-full [&>*]:flex-1">
                  <ListingCard listing={listing} priority={idx === 0} compact className="h-full" />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "searches" && (
        <>
          {searches.length === 0 ? (
            <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border px-6 py-20 text-center">
              <Bell className="size-10 text-muted" />
              <h2 className="mt-4 text-lg font-semibold">Chưa có tìm kiếm nào được lưu</h2>
              <p className="mt-1 max-w-md text-sm text-muted">
                Bấm nút “Lưu tìm kiếm” trên trang tìm kiếm để nhận cảnh báo ngay khi có bất động sản mới khớp tiêu chí.
              </p>
              <Link href="/tim-kiem" className="mt-6 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white">
                Tạo bộ lọc tìm kiếm
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {searches.map((s) => (
                <article
                  key={s.id}
                  className="flex flex-col justify-between gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center"
                >
                  <div>
                    <Link href={s.href} className="text-base font-bold hover:text-brand-strong hover:underline">
                      {s.label}
                    </Link>
                    <p className="mt-1 text-xs text-muted">
                      Lưu ngày {s.createdAt} · {s.notify ? "Đang bật cảnh báo Zalo / Web Push" : "Đã tắt thông báo"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleNotify(s.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition",
                        s.notify
                          ? "border-brand bg-brand-soft text-brand-strong"
                          : "border-border text-muted hover:text-foreground",
                      )}
                    >
                      {s.notify ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
                      {s.notify ? "Đang bật thông báo" : "Bật thông báo"}
                    </button>
                    <Link
                      href={s.href}
                      className="inline-flex items-center gap-1 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background hover:opacity-90"
                    >
                      Mở kết quả <ArrowUpRight className="size-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(s.id)}
                      aria-label={`Xoá tìm kiếm ${s.label}`}
                      className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
