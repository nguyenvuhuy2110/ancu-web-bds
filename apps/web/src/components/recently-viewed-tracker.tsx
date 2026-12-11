"use client";

import { useEffect } from "react";
import { recordRecentlyViewed } from "@/lib/recently-viewed";

export function RecentlyViewedTracker({ id }: { id: string }) {
  useEffect(() => {
    recordRecentlyViewed(id);

    const sessionKey = `ancu:viewed:${id}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, "1");
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }

    void fetch(`/api/listings/${encodeURIComponent(id)}/view`, {
      method: "POST",
      keepalive: true,
    }).catch(() => {});
  }, [id]);

  return null;
}
