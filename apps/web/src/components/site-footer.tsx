"use client";

import Link from "next/link";
import { ArrowUpRight, MapPin, PhoneCall } from "lucide-react";
import { CITIES } from "@/lib/data/locations";
import { UI_COPY, useLocale } from "@/lib/i18n";
import { Logo } from "./logo";

const ECOSYSTEM_HREFS = [
  "/du-an",
  "/dinh-gia",
  "/thi-truong",
  "/moi-gioi",
  "/cong-cu",
  "/cam-nang",
  "/bang-gia",
  "/tin-nhan",
] as const;

const SUPPORT_AND_LEGAL_HREFS = [
  "/gioi-thieu",
  "/tro-giup",
  "/lien-he",
  "/quy-che-hoat-dong",
  "/chinh-sach-bao-mat",
  "/dieu-khoan-su-dung",
  "/giai-quyet-khieu-nai",
] as const;

const FOOTER_DISTRICT_EN: Record<string, string> = {
  "quan-1": "District 1",
  "quan-3": "District 3",
  "thu-duc": "Thu Duc",
  "quan-7": "District 7",
  "binh-thanh": "Binh Thanh",
  "phu-nhuan": "Phu Nhuan",
  "go-vap": "Go Vap",
  "tay-ho": "Tay Ho",
  "cau-giay": "Cau Giay",
  "nam-tu-liem": "Nam Tu Liem",
  "ba-dinh": "Ba Dinh",
  "hoan-kiem": "Hoan Kiem",
  "son-tra": "Son Tra",
  "ngu-hanh-son": "Ngu Hanh Son",
  "hai-chau": "Hai Chau",
};

export function SiteFooter({ showDemoNotice = false }: { showDemoNotice?: boolean }) {
  const { locale } = useLocale();
  const copy = UI_COPY[locale].footer;
  const isVi = locale === "vi";

  const headlineStatement = isVi
    ? "Chuẩn mực mới cho giao dịch bất động sản minh bạch và hiện đại."
    : "The modern benchmark for verified, AI-powered Vietnam real estate.";

  const [hcm, hanoi, danang] = CITIES;

  return (
    <footer className="relative mt-24 border-t border-[#1E2636] bg-[#0B0F17] pb-24 text-[#F8FAFC] md:pb-0">
      <div className="container-page py-16 sm:py-20">
        {/* Top Brand & Private Advisory Card */}
        <div className="grid gap-10 border-b border-[#1E2636] pb-14 lg:grid-cols-12 lg:items-end">
          <div className="space-y-4 lg:col-span-7">
            <Logo tone="dark" showByline />
            <p className="font-display max-w-2xl text-3xl font-semibold leading-[1.15] tracking-[-0.01em] text-[#F8FAFC] sm:text-4xl">
              {headlineStatement}
            </p>
            <p className="max-w-xl text-sm leading-relaxed text-[#CBD5E1]">{copy.tagline}</p>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-[#E6C075]">
              <MapPin className="size-3.5" aria-hidden />
              {isVi ? "TP. Hồ Chí Minh · Hà Nội · Đà Nẵng" : "Ho Chi Minh City · Hanoi · Da Nang"}
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/12 bg-[#121826] p-6 shadow-xl">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold tracking-wider text-[#F2D18C] uppercase">
                  {isVi ? "Tư vấn & Ký gửi chuyên biệt" : "Private Advisory · 24/7"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4ADE9E]/35 bg-[#0F2920] px-2.5 py-0.5 text-[11px] font-semibold text-[#8CE8C2]">
                  <span className="size-1.5 rounded-full bg-[#4ADE9E]" aria-hidden />
                  {isVi ? "Trực tuyến" : "Live Desk"}
                </span>
              </div>
              <p className="font-display mt-3 text-2xl font-semibold text-[#F8FAFC]">
                {isVi ? "Thẩm định pháp lý & Ký gửi nhanh" : "Title Verification & Exclusive Listing"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#CBD5E1] tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <PhoneCall className="size-4 text-[#F2D18C]" aria-hidden />
                  1900 6868
                </span>
                <span aria-hidden="true" className="text-[#64748B]">
                  ·
                </span>
                <Link
                  href="/lien-he"
                  className="font-semibold text-[#F2D18C] underline-offset-4 hover:underline"
                >
                  hotro@ancu.vn
                </Link>
              </div>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link
                  href="/dang-tin"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#855818] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6C4611]"
                >
                  {isVi ? "Đăng tin bất động sản" : "List a Property"}
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
                <Link
                  href="/tim-kiem?view=map"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-[#192234] px-4 py-2 text-xs font-semibold text-white transition hover:border-[#F2D18C]/60"
                >
                  {copy.mapCta}
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Clean Directory (No numbering prefixes) */}
        <div className="grid gap-10 pt-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <h3 className="mb-4 text-xs font-bold tracking-[0.1em] text-white uppercase">
              {copy.ecosystemTitle}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
              {ECOSYSTEM_HREFS.map((href) => (
                <li key={href}>
                  <Link href={href} className="transition-colors duration-200 hover:text-white">
                    {copy.ecosystemLinks[href]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-xs font-bold tracking-[0.1em] text-white uppercase">
              {copy.supportTitle}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
              {SUPPORT_AND_LEGAL_HREFS.map((href) => (
                <li key={href}>
                  <Link href={href} className="transition-colors duration-200 hover:text-white">
                    {copy.supportLinks[href]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-xs font-bold tracking-[0.1em] text-white uppercase">
              {isVi
                ? hcm
                  ? `${hcm.name} & ${hanoi?.name ?? ""}`
                  : "Khu vực trọng điểm"
                : "Ho Chi Minh City & Hanoi"}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
              {hcm?.districts.slice(0, 4).map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/nha-dat/ban-can-ho-${d.slug}`}
                    className="transition-colors duration-200 hover:text-white"
                  >
                    {copy.cityPrefix}
                    {isVi ? d.name : (FOOTER_DISTRICT_EN[d.slug] ?? d.name)}
                  </Link>
                </li>
              ))}
              {hanoi?.districts.slice(0, 4).map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/nha-dat/ban-can-ho-${d.slug}`}
                    className="transition-colors duration-200 hover:text-white"
                  >
                    {copy.cityPrefix}
                    {isVi ? d.name : (FOOTER_DISTRICT_EN[d.slug] ?? d.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-xs font-bold tracking-[0.1em] text-white uppercase">
              {isVi
                ? danang
                  ? `${danang.name} & Trải nghiệm 3D`
                  : "Trải nghiệm 3D"
                : "Da Nang & 3D Experiences"}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
              {danang?.districts.slice(0, 4).map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/nha-dat/ban-can-ho-${d.slug}`}
                    className="transition-colors duration-200 hover:text-white"
                  >
                    {copy.cityPrefix}
                    {isVi ? d.name : (FOOTER_DISTRICT_EN[d.slug] ?? d.name)}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={showDemoNotice ? "/du-an/the-metropole-thu-thiem" : "/du-an"}
                  className="transition-colors duration-200 hover:text-white"
                >
                  {showDemoNotice
                    ? isVi
                      ? "Dự án The Metropole Thủ Thiêm"
                      : "The Metropole Thu Thiem"
                    : isVi
                      ? "Danh sách dự án nổi bật"
                      : "Featured Developments"}
                </Link>
              </li>
              <li>
                <Link
                  href="/tim-kiem?view=map"
                  className="transition-colors duration-200 hover:text-white"
                >
                  {copy.mapLink}
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Legal & Compliance Plinth */}
      <div className="border-t border-[#1E2636] bg-[#070A10]">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-[#94A3B8] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <p>
              {copy.copyright}
              {showDemoNotice ? ` ${copy.demoNotice}` : null}
            </p>
            <Link
              href="/gioi-thieu#tac-gia"
              aria-label={copy.craftedPillAria}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6C075]/35 bg-[#1B170F] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] text-[#F2D18C] transition hover:border-[#F2D18C]/70 hover:bg-[#241E12] hover:text-[#FFF3D1]"
            >
              <span aria-hidden="true">✦</span>
              <span>{copy.craftedPill}</span>
            </Link>
          </div>
          <p>{copy.compliance}</p>
        </div>
      </div>
    </footer>
  );
}
