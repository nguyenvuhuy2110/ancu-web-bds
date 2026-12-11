import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, ChevronRight, FileText, ShieldAlert } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng dịch vụ AnCư",
  description:
    "Điều khoản và điều kiện sử dụng nền tảng bất động sản AnCư: tài khoản, quy chuẩn đăng tin, sở hữu trí tuệ, công cụ AI và giới hạn trách nhiệm.",
  alternates: { canonical: "/dieu-khoan-su-dung" },
};

const TOC = [
  { id: "chap-thuan", label: "1. Chấp thuận điều khoản" },
  { id: "tai-khoan", label: "2. Tài khoản & bảo mật truy cập" },
  { id: "noi-dung-dang-tin", label: "3. Quy chuẩn tin đăng & hành vi bị cấm" },
  { id: "cong-cu-ai", label: "4. Công cụ AI, định giá & tài liệu mẫu" },
  { id: "so-huu-tri-tue", label: "5. Quyền sở hữu trí tuệ" },
  { id: "gioi-han-trach-nhiem", label: "6. Miễn trừ & giới hạn trách nhiệm" },
  { id: "cham-dut", label: "7. Tạm ngưng, chấm dứt & luật áp dụng" },
] as const;

export default function TermsOfUsePage() {
  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Điều khoản sử dụng</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <FileText className="size-3.5" /> Thỏa thuận người dùng AnCư
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Điều khoản sử dụng dịch vụ
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Khi truy cập, đăng ký tài khoản hoặc sử dụng bất kỳ tính năng nào trên AnCư, bạn xác nhận đã đọc, hiểu và đồng ý chịu sự ràng buộc của Điều khoản sử dụng này cùng Quy chế hoạt động và Chính sách bảo mật.
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span className="rounded-full border border-border bg-surface px-3 py-1">Hiệu lực: 01/01/{CURRENT_YEAR}</span>
          <span className="rounded-full border border-border bg-surface px-3 py-1">Luật điều chỉnh: Pháp luật Việt Nam</span>
        </div>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <nav
            aria-label="Mục lục điều khoản sử dụng"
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
                  Chính sách bảo mật (NĐ 13/2023)
                </Link>
              </li>
              <li>
                <Link href="/giai-quyet-khieu-nai" className="block font-medium text-brand hover:underline">
                  Giải quyết khiếu nại
                </Link>
              </li>
            </ul>
          </div>
        </aside>

        <article className="space-y-6">
          <section
            id="chap-thuan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">1. Chấp thuận điều khoản</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Người dùng sử dụng dịch vụ của AnCư phải đủ 18 tuổi trở lên và có đầy đủ năng lực hành vi dân sự theo Bộ luật Dân sự Việt Nam, hoặc là tổ chức được thành lập hợp pháp thông qua người đại diện có thẩm quyền. Nếu không đồng ý với bất kỳ điều khoản nào, vui lòng ngừng truy cập và không gửi thông tin lên hệ thống.
            </p>
          </section>

          <section
            id="tai-khoan"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">2. Tài khoản &amp; bảo mật truy cập</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Mỗi cá nhân chỉ được đăng ký tài khoản bằng số điện thoại chính chủ; nghiêm cấm mạo danh người khác hoặc giả mạo Chứng chỉ hành nghề môi giới bất động sản.</li>
              <li>Bạn có trách nhiệm bảo mật mã OTP, khóa Passkey và thiết bị đã đăng nhập. Mọi thao tác phát sinh từ phiên đăng nhập hợp lệ được xem là hành vi của chủ tài khoản.</li>
              <li>Khi phát hiện truy cập trái phép, hãy sử dụng tính năng &ldquo;Đăng xuất mọi thiết bị&rdquo; trong khu vực tài khoản và thông báo ngay cho Bộ phận hỗ trợ AnCư.</li>
            </ul>
          </section>

          <section
            id="noi-dung-dang-tin"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <ShieldAlert className="size-5 text-brand" /> 3. Quy chuẩn tin đăng &amp; hành vi bị cấm
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Mọi tin rao bất động sản trên AnCư phải tuân thủ Luật Kinh doanh BĐS 2023 và Luật Quảng cáo. Các hành vi sau bị nghiêm cấm tuyệt đối:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>Đăng giá thấp bất thường để &ldquo;câu cuộc gọi&rdquo;, rao bán tài sản đã giao dịch hoặc không có thật.</li>
              <li>Sử dụng hình ảnh cắt ghép sai thực tế, chèn logo/watermark website đối thủ hoặc ảnh vi phạm bản quyền.</li>
              <li>Đăng dự án chưa được cấp phép mở bán, đất nông nghiệp phân lô trái phép hoặc đất đang tranh chấp/kê biên.</li>
              <li>Dùng bot tự động thu thập số điện thoại, gửi tin nhắn quảng cáo hàng loạt (spam) hoặc can thiệp trái phép vào hệ thống API/máy chủ AnCư.</li>
            </ul>
          </section>

          <section
            id="cong-cu-ai"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">4. Công cụ AI, định giá &amp; tài liệu mẫu</h2>
            <div className="mt-4 rounded-2xl border border-brand/25 bg-brand-soft/40 p-4 text-sm leading-relaxed text-foreground/90">
              <p className="flex items-center gap-2 font-semibold text-brand-strong">
                <AlertCircle className="size-4 shrink-0" /> Lưu ý quan trọng về kết quả từ AI
              </p>
              <p className="mt-1.5">
                Kết quả AI Định giá (AVM), Trợ lý AI tư vấn, Soi Sổ hồng OCR, tính toán thuế phí, dự phóng dòng tiền, phong thủy Bát Trạch và mẫu Hợp đồng đặt cọc ký số SHA-256 chỉ mang tính chất <strong>tham khảo và hỗ trợ quyết định</strong>. Các công cụ này không thay thế chứng thư thẩm định giá độc lập, tư vấn pháp lý của luật sư hoặc công chứng viên theo luật định.
              </p>
            </div>
          </section>

          <section
            id="so-huu-tri-tue"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">5. Quyền sở hữu trí tuệ</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              Nhãn hiệu AnCư, giao diện, mã nguồn, thuật toán tìm kiếm/định giá, biểu đồ dữ liệu thị trường và các bài cẩm nang biên tập thuộc quyền sở hữu trí tuệ của AnCư. Khi tải tin đăng và hình ảnh lên nền tảng, bạn vẫn giữ quyền sở hữu đối với nội dung của mình nhưng cấp cho AnCư quyền không độc quyền để hiển thị, tối ưu định dạng và quảng bá tin đăng đó trên hệ sinh thái AnCư.
            </p>
          </section>

          <section
            id="gioi-han-trach-nhiem"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">6. Miễn trừ &amp; giới hạn trách nhiệm</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">
              <li>AnCư là sàn trung gian cung cấp công cụ kết nối thông tin; người mua và người bán tự chịu trách nhiệm kiểm tra thực địa, xác minh quy hoạch, tình trạng thế chấp và ký kết hợp đồng công chứng.</li>
              <li>AnCư không chịu trách nhiệm đối với thiệt hại gián tiếp phát sinh từ sự kiện bất khả kháng (thiên tai, sự cố đường truyền viễn thông quốc gia, tấn công mạng vượt quá biện pháp phòng ngừa tiêu chuẩn).</li>
              <li>Trong mọi trường hợp liên quan đến gói dịch vụ trả phí, mức bồi thường tối đa của AnCư không vượt quá tổng số tiền phí người dùng đã thanh toán cho gói dịch vụ phát sinh tranh chấp đó.</li>
            </ul>
          </section>

          <section
            id="cham-dut"
            className="scroll-mt-24 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card sm:p-8"
          >
            <h2 className="text-xl font-bold tracking-tight">7. Tạm ngưng, chấm dứt &amp; luật áp dụng</h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/85">
              AnCư có quyền tạm khóa hoặc chấm dứt tài khoản vi phạm nghiêm trọng Điều khoản này mà không cần báo trước đối với các hành vi gian lận, lừa đảo hoặc xâm phạm an ninh hệ thống. Điều khoản sử dụng này được giải thích và điều chỉnh theo pháp luật nước Cộng hòa Xã hội Chủ nghĩa Việt Nam; mọi tranh chấp không thể thương lượng sẽ được giải quyết tại Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/tro-giup"
                className="inline-flex items-center rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-strong"
              >
                Xem câu hỏi thường gặp
              </Link>
              <Link
                href="/lien-he"
                className="inline-flex items-center rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-surface-2"
              >
                Gửi thắc mắc cho AnCư
              </Link>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}
