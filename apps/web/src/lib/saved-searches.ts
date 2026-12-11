"use client";

import { useCallback, useSyncExternalStore } from "react";

export interface SavedSearchItem {
  id: string;
  label: string;
  href: string;
  notify: boolean;
  createdAt: string;
}

const KEY = "ancu:saved-searches";
const EMPTY: SavedSearchItem[] = [];
const listeners = new Set<() => void>();
let cache: SavedSearchItem[] | null = null;

function read(): SavedSearchItem[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? (parsed as SavedSearchItem[]) : [];
  } catch {
    cache = [];
  }
  return cache ?? EMPTY;
}

function write(items: SavedSearchItem[]) {
  cache = items;
  localStorage.setItem(KEY, JSON.stringify(items));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSavedSearches() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);

  const toggleSave = useCallback((label: string, href: string) => {
    const current = read();
    const existing = current.find((x) => x.href === href);
    if (existing) {
      write(current.filter((x) => x.href !== href));
    } else {
      const next: SavedSearchItem = {
        id: `ss-${Date.now()}`,
        label,
        href,
        notify: true,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      write([next, ...current].slice(0, 20));
    }
  }, []);

  const toggleNotify = useCallback((id: string) => {
    write(read().map((x) => (x.id === id ? { ...x, notify: !x.notify } : x)));
  }, []);

  const remove = useCallback((id: string) => {
    write(read().filter((x) => x.id !== id));
  }, []);

  return {
    items,
    toggleSave,
    toggleNotify,
    remove,
    isSaved: (href: string) => items.some((x) => x.href === href),
  };
}
