import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ChevronRight, FileCheck2, Scale, ShieldCheck } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";

export const metadata: Metadata = {
  title: "Quy chế hoạt động Sàn giao dịch TMĐT AnCư",
  description:
    "Quy chế quản lý hoạt động Sàn giao dịch thương mại điện tử bất động sản AnCư theo Nghị định 52/2013/NĐ-CP, Nghị định 85/2021/NĐ-CP và Luật Kinh doanh BĐS 2023.",
  alternates: { canonical: "/quy-che-hoat-dong" },
};

const TOC = [
  { id: "nguyen-tac-chung", label: "I. Nguyên tắc chung" },
  { id: "quy-dinh-chung", label: "II. Quy định chung & định nghĩa" },
  { id: "quy-trinh-giao-dich", label: "III. Quy trình đăng tin & giao dịch" },
  { id: "quy-trinh-thanh-toan", label: "IV. Quy trình thanh toán dịch vụ" },
  { id: "dam-bao-an-toan", label: "V. Đảm bảo an toàn & kiểm duyệt" },
  { id: "quyen-nghia-vu-bql", label: "VI. Quyền & nghĩa vụ của Ban quản lý" },
  { id: "quyen-nghia-vu-thanh-vien", label: "VII. Quyền & nghĩa vụ của Thành viên" },
  { id: "hieu-luc", label: "VIII. Điều khoản áp dụng & thông tin chủ quản" },
] as const;

const LEGAL_LINKS = [
  { href: "/chinh-sach-bao-mat", label: "Chính sách bảo mật dữ liệu cá nhân" },
  { href: "/dieu-khoan-su-dung", label: "Điều khoản sử dụng dịch vụ" },
  { href: "/giai-quyet-khieu-nai", label: "Quy trình giải quyết khiếu nại" },
] as const;

export default function OperatingRegulationPage() {
  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Quy chế hoạt động</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <Scale className="size-3.5" /> Văn bản pháp lý sàn giao dịch TMĐT
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Quy chế hoạt động Sàn giao dịch TMĐT AnCư
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Ban hành kèm theo quy định quản lý hoạt động Sàn giao dịch thương mại điện tử bất động sản trực tuyến AnCư, tuân thủ Nghị định 52/2013/NĐ-CP, Nghị định 85/2021/NĐ-CP và Luật Kinh doanh Bất động sản 2023.
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span className="rounded-full border border-border bg-surface px-3 py-1">Phiên bản: {CURRENT_YEAR}.1</span>
          <span className="rounded-full border border-border bg-surface px-3 py-1">Hiệu lực: 01/01/{CURRENT_YEAR}</span>
          <span className="rounded-full border border-border bg-surface px-3 py-1">Áp dụng: Toàn bộ thành viên &amp; đối tác</span>
        </div>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <nav
            aria-label="Mục lục quy chế"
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
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Tài liệu liên quan</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {LEGAL_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="block font-medium text-brand hover:text-brand-strong hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <article className="space-y-6">
          <section
            id="nguyen-tac-chung"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">I. Nguyên tắc chung</h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/85">
              <p>
                Sàn giao dịch thương mại điện tử bất động sản <strong>AnCư</strong> do Công ty Cổ phần Công nghệ Bất động sản AnCư xây dựng và vận hành, đóng vai trò là nền tảng trung gian trực tuyến kết nối Chủ đầu tư, Chủ sở hữu bất động sản, Môi giới bất động sản có chứng chỉ hành nghề hợp pháp với Người có nhu cầu mua, bán, cho thuê bất động sản trên lãnh thổ Việt Nam.
              </p>
              <p>
                Tổ chức, cá nhân tham gia giao dịch trên Sàn giao dịch TMĐT AnCư tự do thỏa thuận trên cơ sở tôn trọng quyền và lợi ích hợp pháp của các bên, không trái với quy định của Luật Kinh doanh Bất động sản số 29/2023/QH15, Luật Nhà ở 2023, Luật Đất đai 2024 và các quy định về thương mại điện tử hiện hành.
              </p>
              <p>
                Bất động sản được đăng tin chào bán, cho thuê trên AnCư phải đáp ứng đầy đủ điều kiện đưa vào kinh doanh theo quy định pháp luật; nghiêm cấm hành vi đăng tin ảo, sai lệch diện tích, sai giá chào bán, dùng hình ảnh giả mạo hoặc quảng cáo dự án chưa đủ điều kiện huy động vốn.
              </p>
            </div>
          </section>

          <section
            id="quy-dinh-chung"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">II. Quy định chung &amp; định nghĩa</h2>
            <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>
                <strong>Ban quản lý Sàn (BQL):</strong> Đơn vị vận hành hạ tầng kỹ thuật, kiểm duyệt nội dung tin đăng, xác thực định danh môi giới và tiếp nhận xử lý khiếu nại.
              </li>
              <li>
                <strong>Người đăng tin (Người bán / Cho thuê / Môi giới):</strong> Cá nhân, hộ gia đình, doanh nghiệp kinh doanh bất động sản hoặc môi giới đã xác thực số điện thoại, eKYC và/hoặc Chứng chỉ hành nghề môi giới bất động sản (CCHN).
              </li>
              <li>
                <strong>Người tìm kiếm (Người mua / Thuê):</strong> Cá nhân, tổ chức truy cập AnCư để tìm kiếm thông tin bất động sản, sử dụng công cụ AI định giá, đặt lịch xem nhà và liên hệ trực tiếp với người đăng tin.
              </li>
              <li>
                <strong>Huy hiệu Xác thực:</strong> Dấu nhận diện do AnCư cấp cho tin đăng đã đối chiếu giấy chứng nhận quyền sử dụng đất/nhà ở (Sổ hồng/Sổ đỏ) hoặc tài khoản môi giới đã xác minh CCHN và CCCD.
              </li>
            </ul>
          </section>

          <section
            id="quy-trinh-giao-dich"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">III. Quy trình đăng tin &amp; giao dịch</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
                <p className="text-sm font-semibold text-brand-strong">1. Quy trình dành cho Người mua / Thuê</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm text-foreground/85">
                  <li>Tìm kiếm bất động sản bằng bộ lọc hoặc truy vấn ngôn ngữ tự nhiên AI.</li>
                  <li>Kiểm tra thông tin pháp lý, lịch sử giá, mặt bằng và đơn giá khu vực.</li>
                  <li>Nhắn tin trực tiếp hoặc đặt lịch xem nhà thực tế với người đăng tin.</li>
                  <li>Xác minh hồ sơ pháp lý gốc và ký kết hợp đồng công chứng theo luật định.</li>
                </ol>
              </div>
              <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
                <p className="text-sm font-semibold text-brand-strong">2. Quy trình dành cho Người đăng tin</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm text-foreground/85">
                  <li>Đăng nhập tài khoản đã xác thực SĐT (và CCHN đối với môi giới).</li>
                  <li>Khai báo trung thực địa chỉ, diện tích, giá, tình trạng pháp lý và ảnh thật.</li>
                  <li>Hệ thống AI kiểm tra tuân thủ &amp; Kiểm duyệt viên duyệt hiển thị (tối đa 4 giờ).</li>
                  <li>Cập nhật trạng thái &ldquo;Đã bán / Đã cho thuê&rdquo; ngay khi hoàn tất giao dịch.</li>
                </ol>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Lưu ý: AnCư không tham gia thu giữ tiền đặt cọc hay tiền thanh toán mua bán bất động sản giữa người mua và người bán. Các bên tự thực hiện thanh toán qua tài khoản ngân hàng minh bạch và công chứng hợp đồng tại tổ chức hành nghề công chứng hợp pháp.
            </p>
          </section>

          <section
            id="quy-trinh-thanh-toan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">IV. Quy trình thanh toán dịch vụ</h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/85">
              <p>
                Người dùng tìm kiếm bất động sản trên AnCư được sử dụng miễn phí. Phí dịch vụ chỉ áp dụng cho các gói đăng tin ưu tiên (VIP, Kim Cương), gói Môi giới Pro hoặc công cụ quảng bá dự án công bố minh bạch tại trang{" "}
                <Link href="/bang-gia" className="font-semibold text-brand hover:underline">
                  Bảng giá dịch vụ
                </Link>
                .
              </p>
              <p>
                Các phương thức thanh toán được hỗ trợ bao gồm chuyển khoản VietQR, cổng thanh toán VNPay, ví điện tử MoMo và ZaloPay. Hóa đơn điện tử GTGT được phát hành theo thông tin doanh nghiệp/cá nhân đăng ký trong khu vực Quản lý thanh toán.
              </p>
              <p>
                Trường hợp tin đăng bị từ chối kiểm duyệt do không đáp ứng quy định hoặc xảy ra lỗi trừ tiền hai lần, AnCư hoàn tiền 100% giá trị gói dịch vụ về phương thức thanh toán ban đầu trong vòng 03–05 ngày làm việc.
              </p>
            </div>
          </section>

          <section
            id="dam-bao-an-toan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">V. Đảm bảo an toàn &amp; kiểm duyệt</h2>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/85">
              <p>
                AnCư áp dụng cơ chế tiền kiểm kết hợp hậu kiểm hai lớp theo Nghị định 85/2021/NĐ-CP:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Hệ thống lọc AI tự động:</strong> Phát hiện từ khóa cấm, tin trùng lặp, giá bất thường lệch quá ngưỡng so với mặt bằng AVM khu vực và dấu hiệu lừa đảo.
                </li>
                <li>
                  <strong>Đội ngũ Kiểm duyệt viên:</strong> Thẩm định hồ sơ pháp lý dự án, xác minh CCHN môi giới và xử lý các báo cáo vi phạm từ cộng đồng trong vòng 24 giờ.
                </li>
                <li>
                  <strong>Chế tài xử lý:</strong> Cảnh cáo, ẩn/gỡ tin đăng không hoàn phí đối với tin giả cố ý, tạm khóa hoặc khóa vĩnh viễn tài khoản vi phạm nghiêm trọng nhiều lần.
                </li>
              </ul>
            </div>
          </section>

          <section
            id="quyen-nghia-vu-bql"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">VI. Quyền &amp; nghĩa vụ của Ban quản lý Sàn</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm leading-relaxed text-foreground/85">
              <div>
                <h3 className="font-semibold text-foreground">Quyền của Ban quản lý</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4">
                  <li>Yêu cầu người đăng tin cung cấp giấy tờ chứng minh quyền sở hữu hoặc ủy quyền môi giới hợp pháp.</li>
                  <li>Từ chối hiển thị, tạm ẩn hoặc gỡ bỏ tin đăng vi phạm pháp luật, thuần phong mỹ tục hoặc Quy chế này.</li>
                  <li>Điều chỉnh bảng giá, tính năng kỹ thuật sau khi thông báo công khai tối thiểu 05 ngày trước khi áp dụng.</li>
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Nghĩa vụ của Ban quản lý</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4">
                  <li>Duy trì hệ thống kỹ thuật ổn định, bảo mật dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.</li>
                  <li>Lưu trữ dữ liệu tin đăng, nhật ký giao dịch và phối hợp cung cấp thông tin cho cơ quan nhà nước khi có yêu cầu hợp pháp.</li>
                  <li>Tiếp nhận và hỗ trợ hòa giải khiếu nại phát sinh theo Quy trình giải quyết khiếu nại công bố trên Sàn.</li>
                </ul>
              </div>
            </div>
          </section>

          <section
            id="quyen-nghia-vu-thanh-vien"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">VII. Quyền &amp; nghĩa vụ của Thành viên</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Được cấp tài khoản riêng, sử dụng công cụ quản lý tin đăng, CRM chăm sóc khách hàng và theo dõi lịch sử giao dịch.</li>
              <li>Chịu trách nhiệm hoàn toàn trước pháp luật về tính chính xác, trung thực và quyền sở hữu trí tuệ của hình ảnh, video, tài liệu pháp lý tải lên AnCư.</li>
              <li>Không sử dụng công cụ tự động thu thập dữ liệu trái phép (scraping), phát tán mã độc, spam tin nhắn hoặc lôi kéo giao dịch lừa đảo.</li>
              <li>Tuân thủ đầy đủ nghĩa vụ thuế phát sinh từ hoạt động kinh doanh, môi giới và chuyển nhượng bất động sản theo pháp luật Việt Nam.</li>
            </ul>
          </section>

          <section
            id="hieu-luc"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/40 p-6 sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Building2 className="size-5 text-brand" /> VIII. Điều khoản áp dụng &amp; Thông tin đơn vị chủ quản
            </h2>
            <div className="mt-4 space-y-2 text-sm leading-relaxed text-foreground/85">
              <p>
                <strong>Đơn vị chủ quản:</strong> Công ty Cổ phần Công nghệ Bất động sản AnCư (thông tin pháp nhân mẫu phục vụ bản demo).
              </p>
              <p>
                <strong>Trụ sở chính:</strong> Tầng 12, Tòa nhà AnCư Tech Tower, Số 68 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh.
              </p>
              <p>
                <strong>Hotline hỗ trợ:</strong> 1900 6868 (08:00 – 20:00 hằng ngày) · <strong>Email:</strong>{" "}
                <a href="mailto:phaply@ancu.vn" className="font-semibold text-brand-strong hover:underline">
                  phaply@ancu.vn
                </a>
              </p>
              <p className="pt-2 text-xs text-muted">
                Quy chế này có hiệu lực kể từ ngày đăng tải trên website AnCư. Mọi sửa đổi, bổ sung sẽ được thông báo trước 05 ngày làm việc.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/giai-quyet-khieu-nai"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-strong"
              >
                <ShieldCheck className="size-4" /> Quy trình khiếu nại
              </Link>
              <Link
                href="/lien-he"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-surface-2"
              >
                <FileCheck2 className="size-4" /> Liên hệ Ban quản lý
              </Link>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}
