"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { useChromeCopy } from "@/lib/i18n";

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const copy = useChromeCopy().error;

  return (
    <div className="container-page flex flex-col items-center py-28 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-danger/15 text-danger">
        <AlertTriangle className="size-7" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight">{copy.title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{copy.body}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
        >
          <RotateCcw className="size-4" aria-hidden /> {copy.retry}
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
        >
          <Home className="size-4" aria-hidden /> {copy.home}
        </Link>
      </div>
    </div>
  );
}
