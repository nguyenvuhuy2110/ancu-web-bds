import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Building2,
  Compass,
  Cpu,
  FileSignature,
  Layers,
  MapPinned,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ArchitecturalCrestSvg } from "@/components/logo";
import { CURRENT_YEAR } from "@/lib/current-time";

export const metadata: Metadata = {
  title: `Giới thiệu AnCư – Nền tảng Bất động sản AI-first ${CURRENT_YEAR}`,
  description: `Tìm hiểu sứ mệnh của AnCư (by NguyenVuHuy) trong việc minh bạch hóa thị trường bất động sản Việt Nam bằng AI tìm kiếm tự nhiên, định giá AVM, soi Sổ hồng OCR và chuẩn pháp lý 2023–${CURRENT_YEAR}.`,
  alternates: { canonical: "/gioi-thieu" },
};

const METRICS = [
  { value: "98,4%", label: "Tỷ lệ tin xác thực thông tin & giá" },
  { value: "< 3 giây", label: "Định giá AI (AVM) theo dữ liệu giao dịch" },
  { value: "100%", label: "Môi giới đối tác gắn mã CCHN / eKYC" },
  { value: "3 thành phố", label: "Phủ sâu TP.HCM, Hà Nội & Đà Nẵng" },
] as const;

const PILLARS = [
  {
    icon: Sparkles,
    title: "Tìm nhà bằng ngôn ngữ tự nhiên AI",
    desc: "Chỉ cần mô tả nhu cầu bằng một câu nói như trò chuyện với chuyên gia — hệ thống tự phân tích khu vực, loại hình, ngân sách, số phòng ngủ và tiện ích lân cận.",
  },
  {
    icon: Cpu,
    title: "Định giá AVM & Lịch sử biến động giá",
    desc: "Mô hình định giá dựa trên mặt bằng đơn giá từng phường/dự án kết hợp biểu đồ xu hướng 6 quý giúp người mua tránh mua hớ và người bán định giá đúng thị trường.",
  },
  {
    icon: FileSignature,
    title: "Soi Sổ hồng OCR & Hợp đồng ký số SHA-256",
    desc: "Đối chiếu nhanh thông tin thửa đất, diện tích, tình trạng pháp lý và tạo hợp đồng đặt cọc có dấu vân tay băm SHA-256 theo Luật Giao dịch điện tử 2023.",
  },
  {
    icon: ShieldCheck,
    title: "Kiểm duyệt hai lớp & Xác thực Môi giới",
    desc: "Kết hợp AI sàng lọc tin ảo, ảnh trùng và đội ngũ Kiểm duyệt viên xác minh Chứng chỉ hành nghề môi giới (CCHN) nhằm loại bỏ tin rác, giá câu khách.",
  },
] as const;

const COMPLIANCE = [
  {
    code: "Luật KDBĐS 2023",
    title: "Minh bạch hồ sơ & điều kiện mở bán",
    desc: "Yêu cầu khai báo rõ tình trạng pháp lý, giấy phép dự án và mã CCHN của tổ chức, cá nhân hành nghề môi giới bất động sản.",
  },
  {
    code: "NĐ 13/2023/NĐ-CP",
    title: "Bảo vệ dữ liệu cá nhân chuẩn mực",
    desc: "Người dùng chủ động kiểm soát cookie, tải xuống bản sao dữ liệu cá nhân và thực hiện quyền xóa tài khoản bất kỳ lúc nào.",
  },
  {
    code: "NĐ 52 & 85/2021",
    title: "Quản trị Sàn TMĐT có trách nhiệm",
    desc: "Công khai Quy chế hoạt động, cơ chế xử lý khiếu nại 4 bước, nhật ký kiểm toán quản trị và hoàn tiền rõ ràng.",
  },
] as const;

const LEADERSHIP = [
  {
    initials: "NA",
    name: "Nguyễn Anh Khoa",
    role: "Đồng sáng lập & Giám đốc điều hành (CEO)",
    bio: "12 năm kinh nghiệm phát triển nền tảng công nghệ tiêu dùng và hệ thống dữ liệu bất động sản tại Việt Nam & Singapore.",
  },
  {
    initials: "TM",
    name: "Trần Minh Châu",
    role: "Giám đốc Công nghệ & AI (CTO)",
    bio: "Chuyên gia xử lý ngôn ngữ tự nhiên tiếng Việt và hệ thống định giá tài sản tự động (AVM) quy mô lớn.",
  },
  {
    initials: "LH",
    name: "Luật sư Lê Hoàng Nam",
    role: "Cố vấn Pháp lý & Tuân thủ",
    bio: "Chuyên sâu về Luật Kinh doanh Bất động sản 2023, Luật Nhà ở, pháp lý dự án và bảo vệ dữ liệu cá nhân.",
  },
] as const;

const CREATOR_DISCIPLINES = [
  {
    icon: Cpu,
    title: "Kiến trúc hệ thống Full-Stack & Bảo mật",
    desc: "Thiết kế trên Next.js 16.5 App Router, React 19, tầng lưu trữ ACID an toàn đa luồng, xác thực OTP + Passkey WebAuthn FIDO2, phân quyền RBAC 4 vai trò và cổng thanh toán HMAC IPN.",
  },
  {
    icon: Layers,
    title: "Kỹ thuật Không gian 3D WebGL & GIS",
    desc: "Xây dựng mặt bằng CAD 2D liên thông nội thất 3D Dollhouse theo mét thực, sa bàn kiến trúc Tower 3D, bản đồ vệ tinh GIS đổ bóng mặt trời và trình duyệt Tour 360° mượt mà.",
  },
  {
    icon: Compass,
    title: "Ngôn ngữ Thương hiệu & Trải nghiệm Thủ công",
    desc: "Chế tác biểu trưng kiến trúc A·C Pavilion & Horizon Arc, hệ thống thiết kế song ngữ VI/EN chuẩn mực và kiểm định chặt chẽ độ tương phản WCAG 2.1 AA trên mọi khung hình.",
  },
] as const;

export default function AboutPage() {
  const hasBrandShowcasePlate = existsSync(
    join(process.cwd(), "public", "images", "brand", "ancu-crest-showcase.jpg"),
  );

  return (
    <div className="container-page py-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface p-8 shadow-card sm:p-12">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
            <Building2 className="size-3.5" /> Về AnCư · PropTech Việt Nam {CURRENT_YEAR}
          </span>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Minh bạch từng mét vuông, an tâm từng quyết định an cư
          </h1>
          <p className="text-base leading-relaxed text-muted sm:text-lg">
            AnCư được xây dựng với sứ mệnh thay đổi trải nghiệm mua bán và cho thuê nhà đất tại Việt Nam: nói không với tin ảo, đặt dữ liệu xác thực và công cụ pháp lý vào tay mọi người dân.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/tim-kiem"
              className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              Khám phá nhà đất ngay <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/cong-cu"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold transition hover:bg-surface-2"
            >
              Trải nghiệm công cụ Pháp lý AI
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics */}
      <section aria-label="Con số minh bạch" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {METRICS.map((m) => (
          <div
            key={m.label}
            className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card"
          >
            <p className="text-3xl font-bold tracking-tight text-brand-strong">{m.value}</p>
            <p className="mt-1.5 text-sm text-muted">{m.label}</p>
          </div>
        ))}
      </section>

      {/* AI-first Pillars */}
      <section className="mt-16">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-brand">Kiến trúc AI-first {CURRENT_YEAR}</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Công nghệ giải quyết tận gốc nỗi lo khi giao dịch bất động sản
          </h2>
        </div>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card"
              >
                <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand-strong">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-lg font-bold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Legal Standards */}
      <section className="mt-16 rounded-[var(--radius-card)] border border-border bg-surface-2/60 p-6 sm:p-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-brand">
              <Scale className="size-4" /> Chuẩn mực pháp lý
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Vận hành thượng tôn pháp luật Việt Nam
            </h2>
          </div>
          <Link href="/quy-che-hoat-dong" className="text-sm font-semibold text-brand hover:underline">
            Xem đầy đủ Quy chế hoạt động →
          </Link>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {COMPLIANCE.map((c) => (
            <div key={c.code} className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                {c.code}
              </span>
              <h3 className="mt-3 text-base font-bold">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{c.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Team */}
      <section className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-brand">
              <Users className="size-4" /> Đội ngũ &amp; Cố vấn
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Kết hợp chuyên gia công nghệ, dữ liệu và pháp lý bất động sản
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Award className="size-4 text-brand" /> Thông tin nhân sự minh họa bản demo
          </span>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {LEADERSHIP.map((person) => (
            <div
              key={person.name}
              className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card"
            >
              <div className="flex items-center gap-3.5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-base font-bold text-brand-strong">
                  {person.initials}
                </span>
                <div>
                  <h3 className="font-bold">{person.name}</h3>
                  <p className="text-xs font-medium text-brand-strong">{person.role}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">{person.bio}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Creator & System Architecture Showcase */}
      <section
        id="tac-gia"
        aria-labelledby="tac-gia-heading"
        className="mt-16 scroll-mt-24 overflow-hidden rounded-[var(--radius-card)] border border-[#E6C075]/30 bg-[#0B0F17] p-6 text-[#F5F2EB] shadow-card sm:p-10"
        data-author="NguyenVuHuy"
      >
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E6C075]/35 bg-[#1B170F] px-3.5 py-1 text-xs font-semibold tracking-[0.08em] text-[#F2D18C] uppercase">
              <span aria-hidden="true">✦</span> Signature Edition · by NguyenVuHuy
            </span>
            <h2
              id="tac-gia-heading"
              className="font-display text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl"
            >
              Tác giả &amp; Kiến trúc hệ thống —{" "}
              <span className="text-[#E8C379]">by NguyenVuHuy</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
              AnCư Spatial Realty được thiết kế và phát triển trọn vẹn bởi{" "}
              <strong className="font-semibold text-[#F8FAFC]">NguyenVuHuy</strong> — kết hợp tư duy kiến trúc
              phần mềm chuẩn Production, đồ họa không gian 3D WebGL/GIS thời gian thực và ngôn ngữ thẩm mỹ
              bất động sản hạng sang cho thị trường Việt Nam năm {CURRENT_YEAR}.
            </p>

            <div className="grid gap-4 pt-2 sm:grid-cols-3">
              {CREATOR_DISCIPLINES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/10 bg-[#121826]/90 p-4"
                  >
                    <span className="grid size-9 place-items-center rounded-xl border border-[#E6C075]/25 bg-[#1B170F] text-[#F2D18C]">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 text-sm font-bold text-[#F8FAFC]">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-[#E6C075]/30 bg-gradient-to-br from-[#161D2B] via-[#0D1119] to-[#06080C] p-6 shadow-xl">
              {hasBrandShowcasePlate ? (
                <div className="space-y-5">
                  <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/10">
                    <Image
                      src="/images/brand/ancu-crest-showcase.jpg"
                      alt="Biểu trưng điêu khắc kiến trúc AnCư Spatial Realty thiết kế bởi NguyenVuHuy"
                      width={1600}
                      height={900}
                      className="size-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <ArchitecturalCrestSvg className="size-16 shrink-0" idPrefix="about-creator-crest" />
                    <div className="min-w-0">
                      <p className="font-display text-xl font-bold tracking-[0.1em] text-[#F5F2EB] uppercase">
                        AN <span className="text-[#E8C379]">CƯ</span>
                      </p>
                      <p className="text-[10px] font-semibold tracking-[0.24em] text-[#B8B0A0] uppercase">
                        SPATIAL REALTY · {CURRENT_YEAR}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#F2D18C]">
                        Crafted &amp; Engineered by NguyenVuHuy
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center py-6 text-center">
                  <div className="relative grid place-items-center rounded-3xl border border-[#E6C075]/25 bg-[#0A0E16] p-5 shadow-2xl">
                    <ArchitecturalCrestSvg className="size-24" idPrefix="about-creator-medallion" />
                  </div>
                  <p className="font-display mt-5 text-2xl font-bold tracking-[0.12em] text-[#F5F2EB] uppercase">
                    AN <span className="text-[#E8C379]">CƯ</span>
                  </p>
                  <p className="mt-1 text-[10px] font-semibold tracking-[0.26em] text-[#B8B0A0] uppercase">
                    INTERLOCKING A·C PAVILION &amp; HORIZON ARC
                  </p>
                  <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#E6C075]/35 bg-[#1B170F] px-3.5 py-1 text-xs font-semibold text-[#F2D18C]">
                    <span aria-hidden="true">✦</span>
                    <span>Designed &amp; Built by NguyenVuHuy</span>
                  </p>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-[#CBD5E1]">
                <span>Biểu trưng &amp; Kiến trúc hệ thống</span>
                <a
                  href="/humans.txt"
                  className="font-mono font-semibold text-[#F2D18C] underline-offset-4 hover:underline"
                >
                  /humans.txt
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/50 p-8 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <BadgeCheck className="size-5 text-brand" /> Hợp tác cùng AnCư hoặc cần hỗ trợ?
          </h2>
          <p className="max-w-xl text-sm text-muted">
            Dành cho Chủ đầu tư, Sàn môi giới chuyên nghiệp hoặc người mua nhà cần tư vấn sử dụng nền tảng.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/lien-he"
            className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            <MapPinned className="size-4" /> Liên hệ AnCư
          </Link>
          <Link
            href="/tro-giup"
            className="inline-flex items-center rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
          >
            Trung tâm trợ giúp
          </Link>
        </div>
      </section>
    </div>
  );
}
