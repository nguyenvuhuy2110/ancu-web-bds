"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below for non-HTTPS or restricted clipboard contexts */
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/** Web Share API (mobile: chia sẻ Zalo/Messenger), fallback copy link */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* người dùng huỷ hoặc trình duyệt từ chối Web Share */
      }
    }
    const ok = await copyTextWithFallback(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-2"
    >
      {copied ? <Check className="size-[18px] text-brand" /> : <Share2 className="size-[18px]" />}
      {copied ? "Đã sao chép" : "Chia sẻ"}
    </button>
  );
}
