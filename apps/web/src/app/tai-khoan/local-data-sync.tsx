"use client";

import { useEffect, useRef } from "react";
import { syncUserLocalDataAction } from "@/lib/account-actions";
import type { SavedSearchSyncItem } from "@/lib/store";

interface RawSavedSearch {
  id?: string;
  label?: string;
  href?: string;
  notify?: boolean;
  alert?: boolean;
}

export function readLocalAccountSnapshot(): {
  favorites: string[];
  priceWatches: string[];
  savedSearches: SavedSearchSyncItem[];
} {
  try {
    const favRaw = JSON.parse(localStorage.getItem("ancu:favorites") ?? "[]");
    const watchRaw = JSON.parse(localStorage.getItem("ancu:price-watches") ?? "[]");
    const searchRaw = JSON.parse(localStorage.getItem("ancu:saved-searches") ?? "[]");

    const favorites = Array.isArray(favRaw)
      ? favRaw.filter((x): x is string => typeof x === "string")
      : [];
    const priceWatches = Array.isArray(watchRaw)
      ? watchRaw.filter((x): x is string => typeof x === "string")
      : [];
    const savedSearches: SavedSearchSyncItem[] = Array.isArray(searchRaw)
      ? (searchRaw as RawSavedSearch[])
          .filter((x) => typeof x?.href === "string" && typeof x?.label === "string")
          .map((x, idx) => ({
            id: typeof x.id === "string" ? x.id : `ss-local-${idx + 1}`,
            label: String(x.label),
            href: String(x.href),
            alert: Boolean(x.notify ?? x.alert ?? true),
          }))
      : [];

    return { favorites, priceWatches, savedSearches };
  } catch {
    return { favorites: [], priceWatches: [], savedSearches: [] };
  }
}

export function LocalDataSync({ userId }: { userId: string }) {
  const syncedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (syncedUserRef.current === userId) return;
    syncedUserRef.current = userId;

    const snapshot = readLocalAccountSnapshot();
    const total =
      snapshot.favorites.length + snapshot.priceWatches.length + snapshot.savedSearches.length;
    if (total === 0) return;

    void syncUserLocalDataAction(snapshot).catch(() => {
      // Im lặng khi đồng bộ nền thất bại
    });
  }, [userId]);

  return null;
}
