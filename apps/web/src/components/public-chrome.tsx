"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

function isStandaloneChromePath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/bao-tri" ||
    pathname.startsWith("/bao-tri/") ||
    pathname === "/thanh-toan/sandbox" ||
    pathname.startsWith("/thanh-toan/sandbox/")
  );
}

/**
 * Ẩn thanh điều hướng / chân trang công khai trên các khu vực có khung riêng
 * (`/admin/*`, `/bao-tri`, `/thanh-toan/sandbox/*`) để tránh chồng 2 header.
 */
export function PublicOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  if (isStandaloneChromePath(pathname)) {
    return null;
  }
  return <>{children}</>;
}
