"use client";

import { useEffect } from "react";
import { CURRENT_YEAR } from "@/lib/current-time";

export interface AncuAuthorIdentity {
  readonly name: string;
  readonly signature: string;
  readonly project: string;
  readonly year: string;
}

declare global {
  interface Window {
    __ANCU_AUTHOR__?: AncuAuthorIdentity;
  }
}

const AUTHOR_IDENTITY: AncuAuthorIdentity = Object.freeze({
  name: "NguyenVuHuy",
  signature: "by NguyenVuHuy",
  project: "AnCư Spatial Realty",
  year: String(CURRENT_YEAR),
});

/**
 * Chữ ký kỹ thuật (ẩn) trên DevTools & đối tượng `window.__ANCU_AUTHOR__`.
 * Chỉ chạy một lần trong phiên trình duyệt và chỉ dùng `console.info` (không phát sinh cảnh báo/lỗi console).
 */
export function AuthorSignature() {
  useEffect(() => {
    if (typeof window === "undefined" || window.__ANCU_AUTHOR__) return;

    try {
      Object.defineProperty(window, "__ANCU_AUTHOR__", {
        value: AUTHOR_IDENTITY,
        writable: false,
        configurable: false,
        enumerable: true,
      });
    } catch {
      return;
    }

    console.info(
      "%c ✦ AN CƯ · SPATIAL REALTY %c — Crafted by NguyenVuHuy ",
      "background:#0D1119;color:#FBF0CB;border:1px solid #DFB05C;border-right:none;border-radius:6px 0 0 6px;padding:4px 10px;font-weight:700;letter-spacing:0.12em;",
      "background:#855818;color:#FFF9E8;border:1px solid #DFB05C;border-left:none;border-radius:0 6px 6px 0;padding:4px 10px;font-weight:600;",
    );
  }, []);

  return null;
}
