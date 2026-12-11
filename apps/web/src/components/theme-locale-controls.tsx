"use client";

import { useSyncExternalStore } from "react";
import { Globe, Moon, Sun } from "lucide-react";
import { CHROME_COPY, useLocale } from "@/lib/i18n";

export type ThemeMode = "light" | "dark";

/** Khoá lưu lựa chọn giao diện — script chặn trong app/layout.tsx đọc cùng khoá này trước khi vẽ trang */
const THEME_STORAGE_KEY = "ancu:theme";

function readTheme(): ThemeMode {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribeTheme(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Theo dõi giao diện hiện tại qua thuộc tính `data-theme` trên <html> (đồng bộ mọi nút chuyển giao diện) */
export function useTheme(): ThemeMode {
  return useSyncExternalStore(subscribeTheme, readTheme, () => "light" as ThemeMode);
}

export function setTheme(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export function ThemeAndLocaleControls() {
  const { locale, toggle: toggleLocale } = useLocale();
  const dark = useTheme() === "dark";
  const t = CHROME_COPY[locale].theme;

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={toggleLocale}
        aria-label={locale === "vi" ? "VI — Switch to English" : "EN — Chuyển sang Tiếng Việt"}
        title={locale === "vi" ? "Chuyển ngôn ngữ VI / EN" : "Switch language EN / VI"}
        className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-muted transition hover:bg-surface-2 hover:text-foreground"
      >
        <Globe className="size-3.5" aria-hidden />
        <span>{locale.toUpperCase()}</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme(dark ? "light" : "dark")}
        aria-label={dark ? t.toLight : t.toDark}
        title={dark ? t.lightTitle : t.darkTitle}
        className="grid size-9 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground"
      >
        {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </div>
  );
}
