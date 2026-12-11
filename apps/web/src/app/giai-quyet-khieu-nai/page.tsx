import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, Mail, Phone, Scale } from "lucide-react";

export const metadata: Metadata = {
  title: "Cơ chế giải quyết khiếu nại & tranh chấp",
  description:
    "Quy trình tiếp nhận, xác minh và giải quyết khiếu nại tin giả, vi phạm pháp lý, tranh chấp dịch vụ trên Sàn giao dịch TMĐT AnCư.",
  alternates: { canonical: "/giai-quyet-khieu-nai" },
};

const STEPS = [
  {
    step: "Bước 1",
    title: "Tiếp nhận phản ánh",
    sla: "Ngay lập tức – tối đa 04 giờ làm việc",
    desc: "Người dùng gửi báo cáo trực tiếp trên trang chi tiết tin đăng (nút Báo cáo tin sai sự thật), qua biểu mẫu Liên hệ, email khieunai@ancu.vn hoặc Hotline 1900 6868. Hệ thống cấp mã hồ sơ tự động.",
  },
  {
    step: "Bước 2",
    title: "Phân loại & tạm ẩn khẩn cấp",
    sla: "Trong vòng 24 giờ",
    desc: "Kiểm duyệt viên kiểm tra chứng cứ kèm theo (ảnh chụp, tin nhắn, biên lai). Với tin đăng có dấu hiệu lừa đảo hoặc giả mạo pháp lý rõ ràng, AnCư tạm ẩn tin ngay lập tức để bảo vệ cộng đồng.",
  },
  {
    step: "Bước 3",
    title: "Xác minh & đối chất các bên",
    sla: "02 – 05 ngày làm việc",
    desc: "Ban quản lý yêu cầu người đăng tin/môi giới giải trình và cung cấp giấy tờ pháp lý chứng minh trong 48 giờ; tổ chức trao đổi hòa giải giữa các bên nếu phát sinh tranh chấp dịch vụ.",
  },
  {
    step: "Bước 4",
    title: "Kết luận, chế tài & phản hồi",
    sla: "Tối đa 07 ngày làm việc",
    desc: "Thông báo kết quả xử lý bằng văn bản/email: gỡ tin vĩnh viễn, thu hồi huy hiệu xác thực, khóa tài khoản, hoàn phí dịch vụ (nếu thuộc phạm vi gói VIP) hoặc hướng dẫn chuyển cơ quan chức năng.",
  },
] as const;

const TOC = [
  { id: "nguyen-tac", label: "1. Nguyên tắc giải quyết" },
  { id: "pham-vi-tiep-nhan", label: "2. Các nhóm khiếu nại tiếp nhận" },
  { id: "quy-trinh-4-buoc", label: "3. Quy trình xử lý 4 bước & SLA" },
  { id: "che-tai", label: "4. Khung chế tài xử lý vi phạm" },
  { id: "kenh-tiep-nhan", label: "5. Kênh tiếp nhận chính thức" },
] as const;

export default function ComplaintResolutionPage() {
  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Giải quyết khiếu nại</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <Scale className="size-3.5" /> Bảo vệ quyền lợi người tiêu dùng 2023
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Quy trình tiếp nhận &amp; giải quyết khiếu nại
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Cơ chế minh bạch, nhanh chóng nhằm xử lý tin đăng sai sự thật, tranh chấp phí dịch vụ và hành vi vi phạm đạo đức nghề nghiệp môi giới trên Sàn giao dịch TMĐT AnCư theo Nghị định 52/2013/NĐ-CP và Luật Bảo vệ quyền lợi người tiêu dùng 2023.
        </p>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <nav
            aria-label="Mục lục giải quyết khiếu nại"
            className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card"
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Mục lục</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {TOC.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className="block text-muted transition hover:text-brand-strong">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-card">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Văn bản liên quan</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/quy-che-hoat-dong" className="block font-medium text-brand hover:underline">
                  Quy chế hoạt động Sàn TMĐT
                </Link>
              </li>
              <li>
                <Link href="/chinh-sach-bao-mat" className="block font-medium text-brand hover:underline">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link href="/dieu-khoan-su-dung" className="block font-medium text-brand hover:underline">
                  Điều khoản sử dụng
                </Link>
              </li>
            </ul>
          </div>
        </aside>

        <article className="space-y-6">
          <section
            id="nguyen-tac"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">1. Nguyên tắc giải quyết</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Ưu tiên bảo vệ người tìm kiếm nhà ở và tính minh bạch của dữ liệu thị trường bất động sản.</li>
              <li>Tiếp nhận miễn phí, ghi nhận công khai bằng mã hồ sơ và bảo mật danh tính người tố cáo tin giả.</li>
              <li>Giải quyết trên cơ sở thương lượng, hòa giải khách quan và bằng chứng xác thực; tuân thủ đầy đủ yêu cầu phối hợp với cơ quan quản lý nhà nước khi vượt thẩm quyền dân sự của Sàn.</li>
            </ul>
          </section>

          <section
            id="pham-vi-tiep-nhan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">2. Các nhóm khiếu nại được tiếp nhận</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
              {[
                {
                  title: "Tin đăng sai sự thật / tin ảo",
                  body: "Giá rao chênh lệch lớn so với giá bán thật, căn hộ đã bán vẫn rao, dùng ảnh giả hoặc sai vị trí dự án.",
                },
                {
                  title: "Vi phạm hành nghề môi giới",
                  body: "Môi giới cung cấp thông tin sai lệch về pháp lý/quy hoạch, thu phí trái thỏa thuận hoặc có hành vi quấy rối khách hàng.",
                },
                {
                  title: "Dịch vụ VIP & thanh toán",
                  body: "Trừ tiền nhầm, gói tin ưu tiên hiển thị sai thời hạn, sai thông tin xuất hóa đơn GTGT hoặc yêu cầu hoàn tiền.",
                },
                {
                  title: "Bản quyền & dữ liệu cá nhân",
                  body: "Tin đăng sử dụng trái phép hình ảnh/số điện thoại cá nhân hoặc yêu cầu xử lý sự cố quyền riêng tư theo NĐ 13/2023.",
                },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-border bg-surface-2/60 p-4">
                  <p className="font-semibold text-foreground">{item.title}</p>
                  <p className="mt-1.5 text-muted">{item.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section
            id="quy-trinh-4-buoc"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">3. Quy trình xử lý 4 bước &amp; cam kết thời gian (SLA)</h2>
            <ol className="mt-5 space-y-4">
              {STEPS.map((s) => (
                <li key={s.step} className="rounded-2xl border border-border bg-surface-2/50 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">
                        {s.step}
                      </span>
                      <h3 className="text-base font-bold">{s.title}</h3>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-strong">
                      <Clock className="size-3.5" /> {s.sla}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-foreground/85">{s.desc}</p>
                </li>
              ))}
            </ol>
          </section>

          <section
            id="che-tai"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <AlertTriangle className="size-5 text-brand" /> 4. Khung chế tài xử lý vi phạm
            </h2>
            <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-foreground/85">
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                <span>
                  <strong>Vi phạm lần 1 (nhẹ):</strong> Gỡ tin vi phạm, gửi thông báo nhắc nhở và hướng dẫn chỉnh sửa chuẩn xác.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                <span>
                  <strong>Vi phạm tái diễn hoặc đăng tin ảo cố ý:</strong> Gỡ toàn bộ tin sai phạm không hoàn phí VIP, thu hồi huy hiệu xác thực và tạm khóa quyền đăng tin 14–30 ngày.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                <span>
                  <strong>Vi phạm nghiêm trọng (lừa đảo, giả mạo giấy tờ):</strong> Khóa vĩnh viễn tài khoản, đưa số điện thoại vào danh sách chặn và chuyển hồ sơ cho cơ quan Công an có thẩm quyền.
                </span>
              </p>
            </div>
          </section>

          <section
            id="kenh-tiep-nhan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/40 p-6 sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">5. Kênh tiếp nhận khiếu nại chính thức</h2>
            <p className="mt-2 text-sm text-foreground/85">
              Để được xử lý nhanh nhất, vui lòng cung cấp mã tin đăng (hoặc đường dẫn URL), mô tả sự việc và bằng chứng liên quan qua một trong các kênh sau:
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
                <Phone className="size-5 shrink-0 text-brand" />
                <div>
                  <p className="text-xs text-muted">Hotline tiếp nhận khẩn cấp</p>
                  <p className="font-bold">1900 6868 (08:00 – 20:00)</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
                <Mail className="size-5 shrink-0 text-brand" />
                <div>
                  <p className="text-xs text-muted">Email Ban Giải quyết Khiếu nại</p>
                  <a href="mailto:khieunai@ancu.vn" className="font-bold text-brand-strong hover:underline">
                    khieunai@ancu.vn
                  </a>
                </div>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/lien-he"
                className="inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
              >
                Gửi đơn khiếu nại trực tuyến
              </Link>
              <Link
                href="/tro-giup"
                className="inline-flex items-center rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
              >
                Xem Trung tâm trợ giúp
              </Link>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}
