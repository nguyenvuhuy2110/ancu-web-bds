"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { CHROME_COPY, useLocale } from "@/lib/i18n";
import "./globals.css";

const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement,k="ancu:theme",m=window.matchMedia("(prefers-color-scheme: dark)"),s=localStorage.getItem(k);d.dataset.theme=s==="dark"||s==="light"?s:m.matches?"dark":"light";d.lang=localStorage.getItem("ancu:locale")==="en"?"en":"vi"}catch(e){}})();`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useLocale();
  const copy = CHROME_COPY[locale].error;

  return (
    <html lang={locale} className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col items-center justify-center bg-background px-4 py-16 text-foreground antialiased">
        <main className="w-full max-w-md rounded-[var(--radius-card)] border border-border bg-surface p-8 text-center shadow-card">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-danger/15 text-danger">
            <AlertTriangle className="size-7" aria-hidden />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">{copy.globalTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{copy.globalBody}</p>
          {error.digest && (
            <p className="mt-3 rounded-lg bg-surface-2 px-3 py-1.5 font-mono text-xs text-muted">
              {copy.digest}: {error.digest}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              <RotateCcw className="size-4" aria-hidden /> {copy.retry}
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-foreground transition hover:bg-surface-2"
            >
              <Home className="size-4" aria-hidden /> {copy.home}
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
