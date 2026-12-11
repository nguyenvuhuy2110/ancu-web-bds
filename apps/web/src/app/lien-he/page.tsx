import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ChevronRight, Clock, Headphones, Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Liên hệ & Hỗ trợ khách hàng AnCư",
  description:
    "Gửi yêu cầu hỗ trợ, báo cáo vi phạm, hợp tác Chủ đầu tư hoặc yêu cầu về dữ liệu cá nhân đến đội ngũ AnCư. Hotline 1900 6868, văn phòng tại TP.HCM và Hà Nội.",
  alternates: { canonical: "/lien-he" },
};

const OFFICES = [
  {
    city: "Trụ sở chính – TP. Hồ Chí Minh",
    address: "Tầng 12, Tòa nhà AnCư Tech Tower, 68 Nguyễn Huệ, P. Bến Nghé, Quận 1, TP.HCM",
    phone: "(028) 7300 6868",
  },
  {
    city: "Văn phòng đại diện – Hà Nội",
    address: "Tầng 9, Tòa nhà Capital Place, 29 Liễu Giai, Quận Ba Đình, Hà Nội",
    phone: "(024) 7300 6868",
  },
] as const;

export default function ContactPage() {
  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Liên hệ</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <Headphones className="size-3.5" /> Hỗ trợ khách hàng &amp; Đối tác
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Liên hệ đội ngũ AnCư
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Cần giải đáp về tin đăng, xác thực chứng chỉ môi giới, gói VIP, khiếu nại hoặc hợp tác dự án? Hãy gửi biểu mẫu bên dưới hoặc liên hệ trực tiếp qua các kênh chính thức.
        </p>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <ContactForm />

        <aside className="space-y-5">
          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
            <h2 className="text-base font-bold">Kênh hỗ trợ trực tiếp</h2>
            <ul className="mt-4 space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                  <Phone className="size-4" />
                </span>
                <div>
                  <p className="text-xs text-muted">Hotline CSKH &amp; Khiếu nại</p>
                  <p className="font-bold">1900 6868</p>
                  <p className="text-xs text-muted">Nhánh 1: CSKH &amp; Tin đăng · Nhánh 2: Pháp lý &amp; Dữ liệu</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                  <Mail className="size-4" />
                </span>
                <div>
                  <p className="text-xs text-muted">Email chính thức</p>
                  <p className="font-semibold">
                    <a href="mailto:hotro@ancu.vn" className="text-brand-strong hover:underline">
                      hotro@ancu.vn
                    </a>
                  </p>
                  <p className="text-xs text-muted">Khiếu nại: khieunai@ancu.vn · DPO: privacy@ancu.vn</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
                  <Clock className="size-4" />
                </span>
                <div>
                  <p className="text-xs text-muted">Giờ làm việc</p>
                  <p className="font-semibold">08:00 – 20:00 (Thứ 2 – Chủ nhật)</p>
                  <p className="text-xs text-muted">Cam kết phản hồi biểu mẫu trực tuyến trong 2–4 giờ làm việc.</p>
                </div>
              </li>
            </ul>
          </div>

          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Building2 className="size-4 text-brand" /> Văn phòng AnCư
            </h2>
            <div className="mt-4 space-y-4">
              {OFFICES.map((office) => (
                <div key={office.city} className="rounded-2xl border border-border bg-surface-2/50 p-4 text-sm">
                  <p className="font-semibold">{office.city}</p>
                  <p className="mt-1 flex items-start gap-1.5 text-muted">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-brand" />
                    <span>{office.address}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">Điện thoại văn phòng: {office.phone}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Thông tin địa chỉ và tổng đài là thông tin minh họa của bản demo AnCư.</p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/45 p-5 text-sm">
            <p className="font-bold text-brand-strong">Cần tra cứu nhanh hơn?</p>
            <p className="mt-1 text-foreground/80">
              Hơn 90% câu hỏi về đăng tin, xác thực CCHN, định giá AI và thanh toán đã có hướng dẫn tức thì tại Trung tâm trợ giúp.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link href="/tro-giup" className="font-semibold text-brand-strong hover:underline">
                Mở Trung tâm trợ giúp →
              </Link>
              <Link href="/giai-quyet-khieu-nai" className="font-semibold text-brand-strong hover:underline">
                Quy trình khiếu nại →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
