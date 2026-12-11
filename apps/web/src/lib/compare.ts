"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Lưu danh sách tối đa 4 bất động sản đang chọn để so sánh (localStorage).
 */
export const MAX_COMPARE = 4;
const KEY = "ancu:compare";
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.slice(0, MAX_COMPARE) : [];
  } catch {
    cache = [];
  }
  return cache ?? EMPTY;
}

function write(ids: string[]) {
  cache = ids.slice(0, MAX_COMPARE);
  localStorage.setItem(KEY, JSON.stringify(cache));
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

export function useCompare() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);

  const toggle = useCallback((id: string) => {
    const current = read();
    if (current.includes(id)) {
      write(current.filter((x) => x !== id));
    } else {
      write([...current.slice(-(MAX_COMPARE - 1)), id]);
    }
  }, []);

  const remove = useCallback((id: string) => {
    write(read().filter((x) => x !== id));
  }, []);

  const clear = useCallback(() => {
    write([]);
  }, []);

  return { ids, toggle, remove, clear, has: (id: string) => ids.includes(id) };
}
