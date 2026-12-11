"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { useChromeCopy } from "@/lib/i18n";

const STORAGE_KEY = "ancu:cookie-consent";
type ConsentValue = "all" | "essential";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return "essential";
  }
}

function getServerSnapshot(): string | null {
  return "pending";
}

function saveConsent(value: ConsentValue) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
  listeners.forEach((listener) => listener());
}

export function CookieBanner() {
  const consent = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const copy = useChromeCopy().cookie;
  if (consent !== null) return null;

  return (
    <aside
      data-print-hide
      role="dialog"
      aria-label={copy.aria}
      aria-live="polite"
      className="fixed bottom-20 left-4 z-40 w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-border bg-surface/95 p-4 shadow-float backdrop-blur-md md:bottom-5"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <Cookie className="size-4" />
        </span>
        <div className="space-y-1.5 text-xs leading-relaxed text-muted">
          <p className="text-sm font-semibold text-foreground">{copy.title}</p>
          <p>
            {copy.body}{" "}
            <Link href="/chinh-sach-bao-mat" className="font-semibold text-brand hover:underline">
              {copy.policy}
            </Link>
          </p>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => saveConsent("all")}
          className="flex-1 rounded-full bg-brand px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-strong"
        >
          {copy.acceptAll}
        </button>
        <button
          type="button"
          onClick={() => saveConsent("essential")}
          className="flex-1 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-surface-2"
        >
          {copy.essentialOnly}
        </button>
      </div>
    </aside>
  );
}
