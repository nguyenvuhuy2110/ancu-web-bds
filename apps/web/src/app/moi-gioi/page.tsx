import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Building2, FileCheck2, MapPin, MessageCircle, Phone } from "lucide-react";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { getAllAgents } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Môi giới bất động sản đã xác thực",
  description:
    "Danh bạ chuyên viên môi giới có chứng chỉ hành nghề và xác thực eKYC theo Luật Kinh doanh BĐS 2023.",
  alternates: { canonical: "/moi-gioi" },
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export default async function AgentsPage() {
  const agents = await getAllAgents();

  return (
    <div className="pb-6">
      {/* Modern Daylight & Dark-Adaptive Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 size-96 rounded-full bg-brand/8 blur-3xl"
        />
        <div className="container-page relative">
          <div className="max-w-3xl">
            <span className="gold-pill px-3.5 py-1 text-xs">
              <BadgeCheck className="size-3.5" aria-hidden />
              Định danh eKYC &amp; Chứng chỉ hành nghề
            </span>
            <h1 className="font-display mt-3.5 text-4xl font-semibold tracking-[-0.015em] text-foreground sm:text-5xl">
              Chuyên viên môi giới đã xác thực
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              100% cố vấn bất động sản trong danh bạ đã hoàn tất định danh eKYC, đối chiếu Chứng chỉ hành nghề (CCHN) và thuộc sàn giao dịch hợp pháp.
            </p>
          </div>
        </div>
      </section>

      <div className="container-page pt-10">
        {agents.length === 0 ? (
          <section className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-14 text-center shadow-card">
            <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
              <BadgeCheck className="size-7" aria-hidden />
            </span>
            <h2 className="font-display mt-5 text-2xl font-semibold">
              Chưa có chuyên viên môi giới nào được xác thực
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
              Danh bạ chỉ hiển thị chuyên viên đã hoàn tất định danh eKYC và đối chiếu Chứng chỉ hành nghề (CCHN) theo
              Luật Kinh doanh BĐS 2023. Bạn là môi giới? Gửi hồ sơ xác thực ngay trong tài khoản cá nhân.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/tai-khoan"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
              >
                Gửi hồ sơ CCHN / eKYC <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                href="/tim-kiem"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-brand hover:text-brand-strong"
              >
                Khám phá tin đăng
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid items-stretch gap-6 md:grid-cols-2">
            {agents.map((a, idx) => (
              <ScrollReveal key={a.id} delay={idx * 60} className="h-full">
                <article className="editorial-card flex h-full flex-col p-6 sm:p-7">
                  <div>
                    <div className="flex items-start gap-4">
                      <span className="font-display grid size-16 shrink-0 place-items-center rounded-2xl border border-brand/25 bg-brand-soft text-2xl font-bold tracking-wider text-brand-strong">
                        {initials(a.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-2xl font-semibold text-foreground">
                            <Link href={`/moi-gioi/${a.id}`} className="transition-colors hover:text-brand-strong">
                              {a.name}
                            </Link>
                          </h2>
                          <span className="verified-pill px-2.5 py-0.5 text-xs">
                            <BadgeCheck className="size-3.5" aria-hidden /> Đã xác thực eKYC
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                          <Building2 className="size-4 text-brand" aria-hidden /> {a.company ?? "Môi giới độc lập"}
                        </p>
                        {a.licenseNo && (
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-xs font-semibold text-foreground tabular-nums">
                            <FileCheck2 className="size-3.5 text-brand" aria-hidden /> CCHN: {a.licenseNo}
                          </p>
                        )}
                      </div>
                    </div>

                    {a.areas.length > 0 && (
                      <p className="mt-4 flex items-start gap-1.5 text-sm text-muted">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                        <span>Khu vực chuyên trách: {a.areas.join(" · ")}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-5">
                    <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-border/70 bg-surface-2/65 p-4 text-sm">
                      <div>
                        <dt className="text-xs text-muted">Danh mục phụ trách</dt>
                        <dd className="font-display mt-0.5 text-xl font-bold text-foreground tabular-nums">
                          {a.listingCount} bất động sản
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Tỷ lệ phản hồi</dt>
                        <dd className="font-display mt-0.5 text-xl font-bold text-brand-strong tabular-nums">
                          {a.responseRate}%
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    <a
                      href={`tel:${a.phone.replace(/\s/g, "")}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-strong"
                    >
                      <Phone className="size-4" aria-hidden /> {a.phone}
                    </a>
                    <a
                      href={`https://zalo.me/${a.phone.replace(/\s/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition hover:border-brand hover:bg-surface-2"
                    >
                      <MessageCircle className="size-4 text-brand" aria-hidden /> Zalo
                    </a>
                    <Link
                      href={`/moi-gioi/${a.id}`}
                      className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-brand-strong hover:underline"
                    >
                      Xem giỏ hàng <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </div>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
