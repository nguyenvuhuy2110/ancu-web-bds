"use client";

import { useSyncExternalStore } from "react";

const KEY = "ancu:recent";
const MAX_RECENT = 8;
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    cache = [];
  }
  return cache ?? EMPTY;
}

export function recordRecentlyViewed(id: string) {
  try {
    const next = [id, ...read().filter((x) => x !== id)].slice(0, MAX_RECENT);
    cache = next;
    localStorage.setItem(KEY, JSON.stringify(next));
    listeners.forEach((l) => l());
  } catch {
    /* trình duyệt chặn storage */
  }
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

export function useRecentlyViewed() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
