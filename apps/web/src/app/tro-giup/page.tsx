import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight, LifeBuoy, MessageSquareText, Phone, ShieldCheck } from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";
import { FaqBrowser, type FaqItem } from "./faq-browser";

export const metadata: Metadata = {
  title: "Trung tâm trợ giúp & Câu hỏi thường gặp (FAQ)",
  description:
    "Giải đáp nhanh mọi thắc mắc về tìm kiếm nhà đất bằng AI, định giá AVM, đăng tin xác thực, chứng chỉ hành nghề môi giới, thanh toán VIP và bảo mật dữ liệu trên AnCư.",
  alternates: { canonical: "/tro-giup" },
};

const FAQ_ITEMS: FaqItem[] = [
  // Người mua & Thuê
  {
    id: "ai-search",
    category: "buyer",
    question: "Tính năng tìm nhà bằng ngôn ngữ tự nhiên AI hoạt động như thế nào?",
    answer:
      "Bạn chỉ cần nhập nhu cầu bằng tiếng Việt tự nhiên như: “căn hộ 2PN Quận 7 dưới 9 tỷ gần trường quốc tế” hoặc “thuê nhà phố Thủ Đức có sân vườn dưới 30 triệu”. Hệ thống AI tự động bóc tách loại hình giao dịch, khu vực, ngân sách, số phòng ngủ và từ khóa tiện ích để lọc kết quả tức thì kèm bản đồ mức giá.",
    tags: ["tìm kiếm", "ai", "ngôn ngữ tự nhiên", "bộ lọc"],
    link: { href: "/tim-kiem", label: "Thử tìm kiếm bằng AI ngay" },
  },
  {
    id: "avm-accuracy",
    category: "buyer",
    question: "Kết quả AI Định giá (AVM) trên AnCư có đáng tin cậy không?",
    answer:
      "Mô hình AVM của AnCư tổng hợp đơn giá theo phường/quận, loại hình tài sản, diện tích, tình trạng pháp lý (Sổ hồng/HĐMB), nội thất và biến động giá 6 quý gần nhất để đưa ra khoảng giá tham chiếu. Tuy nhiên, giá giao dịch thực tế còn phụ thuộc hiện trạng nhà và đàm phán giữa hai bên; kết quả AVM mang tính tham khảo hỗ trợ ra quyết định.",
    tags: ["định giá", "avm", "giá nhà", "thị trường"],
    link: { href: "/dinh-gia", label: "Mở công cụ AI Định giá" },
  },
  {
    id: "verified-badge",
    category: "buyer",
    question: "Làm sao nhận biết tin đăng đã xác thực và tránh gặp tin ảo?",
    answer:
      "Tin đăng có huy hiệu “Đã xác thực” đã vượt qua bước đối chiếu thông tin pháp lý, kiểm tra mức giá so với mặt bằng AVM khu vực và thuộc người bán/môi giới đã xác minh danh tính. Nếu phát hiện giá đăng ảo hoặc căn nhà đã bán nhưng vẫn rao, bạn hãy bấm “Báo cáo tin sai sự thật” ngay trên trang chi tiết để Kiểm duyệt viên xử lý trong 24 giờ.",
    tags: ["xác thực", "tin ảo", "báo cáo", "kiểm duyệt"],
    link: { href: "/giai-quyet-khieu-nai", label: "Xem quy trình xử lý tin ảo" },
  },
  {
    id: "price-watch",
    category: "buyer",
    question: "Tôi có thể theo dõi giảm giá và so sánh nhiều bất động sản cùng lúc không?",
    answer:
      "Có. Trên mỗi tin đăng, bạn có thể bấm biểu tượng Trái tim để lưu tin yêu thích, bấm “Nhận cảnh báo giảm giá” để theo dõi biến động giá và chọn tối đa 4 bất động sản vào bảng So sánh trực quan (đơn giá/m², diện tích, pháp lý, hướng nhà). Khi đăng nhập tài khoản, danh sách này sẽ đồng bộ an toàn trên tài khoản của bạn.",
    tags: ["theo dõi giá", "so sánh", "lưu tin", "yêu thích"],
    link: { href: "/so-sanh", label: "Mở bảng So sánh bất động sản" },
  },
  {
    id: "mortgage-dti",
    category: "buyer",
    question: "Công cụ tính vay ngân hàng và chỉ số DTI hỗ trợ gì cho người mua nhà?",
    answer:
      "Công cụ tính vay tích hợp trên từng trang chi tiết tin đăng hỗ trợ cả hai phương pháp trả góp (dư nợ giảm dần và trả đều hằng tháng), đồng thời tính tỷ lệ nghĩa vụ trả nợ trên thu nhập (DTI) giúp bạn đánh giá nhanh khả năng duyệt vay sơ bộ trước khi đặt cọc.",
    tags: ["vay ngân hàng", "dti", "trả góp", "lãi suất"],
  },

  // Người bán & Môi giới
  {
    id: "post-listing",
    category: "seller",
    question: "Chủ nhà hoặc môi giới cần chuẩn bị gì để tin đăng được duyệt nhanh nhất?",
    answer:
      "Tin đăng được duyệt nhanh (thường trong vòng 1–4 giờ) khi có đầy đủ địa chỉ chính xác, diện tích sử dụng, giá rao sát thị trường, tình trạng pháp lý rõ ràng và tối thiểu 3 hình ảnh thực tế không chèn logo/số điện thoại rác. Hệ thống AI sẽ chấm điểm tuân thủ ngay trong lúc bạn soạn tin để gợi ý hoàn thiện.",
    tags: ["đăng tin", "duyệt tin", "chủ nhà", "môi giới"],
    link: { href: "/dang-tin", label: "Bắt đầu đăng tin ngay" },
  },
  {
    id: "agent-cchn",
    category: "seller",
    question: "Quy trình xác thực Môi giới (CCHN & eKYC) thực hiện ra sao?",
    answer:
      "Theo Luật Kinh doanh BĐS 2023, môi giới chuyên nghiệp cần cung cấp ảnh CCCD đã che mờ thông tin nhạy cảm và số Chứng chỉ hành nghề môi giới bất động sản (CCHN) trong mục Hồ sơ tài khoản. Sau khi Quản trị viên thẩm định trong 24–48 giờ làm việc, tài khoản sẽ được cấp huy hiệu Môi giới xác thực và ưu tiên hiển thị trong Danh bạ Môi giới.",
    tags: ["cchn", "ekyc", "chứng chỉ hành nghề", "môi giới xác thực"],
    link: { href: "/moi-gioi", label: "Xem Danh bạ Môi giới xác thực" },
  },
  {
    id: "manage-my-listings",
    category: "seller",
    question: "Tôi có thể sửa tin, gia hạn hoặc đánh dấu “Đã bán” sau khi đăng không?",
    answer:
      "Hoàn toàn được. Sau khi đăng nhập, bạn truy cập mục “Tin của tôi” trong khu vực Tài khoản để xem tin theo từng trạng thái (Nháp, Chờ duyệt, Đang hiển thị, Bị từ chối kèm lý do cụ thể), chỉnh sửa nội dung, gia hạn thời gian hiển thị hoặc đánh dấu Đã bán / Đã cho thuê chỉ bằng một chạm.",
    tags: ["quản lý tin", "tin của tôi", "sửa tin", "gia hạn", "đã bán"],
    link: { href: "/tai-khoan/tin-cua-toi", label: "Vào trang Tin của tôi" },
  },
  {
    id: "crm-leads",
    category: "seller",
    question: "CRM Môi giới và điểm AI Lead Scoring trên AnCư giúp ích gì?",
    answer:
      "Mỗi khi khách mua đặt lịch xem nhà hoặc gửi yêu cầu tư vấn, khách hàng sẽ tự động đổ về bảng CRM riêng của bạn (bảo mật tuyệt đối, môi giới khác không thể xem). AI tự động chấm điểm tiềm năng (0–100) dựa trên thời gian dự kiến xem nhà và mức độ sẵn sàng tài chính để bạn ưu tiên chăm sóc đúng khách.",
    tags: ["crm", "lead", "khách hàng tiềm năng", "môi giới pro"],
    link: { href: "/quan-ly", label: "Mở CRM Môi giới" },
  },

  // Pháp lý & Thanh toán
  {
    id: "ocr-sha256",
    category: "legal",
    question: "Soi Sổ hồng OCR và Hợp đồng đặt cọc ký số SHA-256 có giá trị pháp lý không?",
    answer:
      "Soi Sổ hồng OCR giúp đối chiếu nhanh số tờ, số thửa, diện tích và tình trạng sở hữu so với tin rao để phát hiện sai lệch sớm. Hợp đồng đặt cọc ký số sử dụng hàm băm mật mã SHA-256 giúp chứng minh tính toàn vẹn văn bản theo Luật Giao dịch điện tử 2023; tuy nhiên, hợp đồng chuyển nhượng quyền sử dụng đất/nhà ở chính thức vẫn bắt buộc công chứng theo Luật Đất đai và Luật Nhà ở.",
    tags: ["sổ hồng", "ocr", "hợp đồng đặt cọc", "sha-256", "ký số"],
    link: { href: "/cong-cu", label: "Mở Bộ công cụ Pháp lý" },
  },
  {
    id: "payment-refund",
    category: "legal",
    question: "AnCư hỗ trợ phương thức thanh toán nào và chính sách hoàn tiền ra sao?",
    answer:
      "AnCư hỗ trợ thanh toán qua VietQR, VNPay, MoMo và ZaloPay cho các gói tin VIP, Kim Cương và Môi giới Pro. Nếu tin đăng trả phí không đạt tiêu chuẩn kiểm duyệt hoặc xảy ra lỗi giao dịch trừ tiền trùng lặp, AnCư cam kết hoàn 100% giá trị gói dịch vụ trong vòng 03–05 ngày làm việc.",
    tags: ["thanh toán", "hoàn tiền", "vip", "vietqr", "vnpay", "momo", "hóa đơn"],
    link: { href: "/bang-gia", label: "Xem Bảng giá dịch vụ" },
  },
  {
    id: "privacy-nd13",
    category: "legal",
    question: "Làm thế nào để tải xuống dữ liệu cá nhân hoặc yêu cầu xóa tài khoản theo NĐ 13/2023?",
    answer:
      "Tuân thủ Điều 9 Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân, bạn có thể chủ động tải xuống toàn bộ bản sao dữ liệu cá nhân (định dạng JSON) hoặc gửi yêu cầu xóa vĩnh viễn tài khoản ngay trong mục Cài đặt tài khoản, hoặc gửi yêu cầu trực tiếp qua biểu mẫu Liên hệ để Bộ phận Bảo vệ Dữ liệu xử lý trong tối đa 72 giờ.",
    tags: ["bảo mật", "nghị định 13", "dữ liệu cá nhân", "xóa tài khoản", "cookie"],
    link: { href: "/chinh-sach-bao-mat", label: "Đọc Chính sách bảo mật" },
  },
  {
    id: "complaint-sla",
    category: "legal",
    question: "Thời gian xử lý khiếu nại hoặc tranh chấp trên AnCư là bao lâu?",
    answer:
      "Mọi báo cáo tin sai sự thật và khiếu nại đều được xác nhận trong tối đa 04 giờ làm việc. Tin có dấu hiệu lừa đảo rõ ràng sẽ bị tạm ẩn trong vòng 24 giờ; các vụ việc cần xác minh, đối chất hồ sơ pháp lý được kết luận và phản hồi bằng văn bản trong tối đa 07 ngày làm việc.",
    tags: ["khiếu nại", "tranh chấp", "thời gian xử lý", "sla"],
    link: { href: "/giai-quyet-khieu-nai", label: "Xem Quy trình giải quyết khiếu nại" },
  },
];

export default function HelpCenterPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <div className="container-page py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }}
      />

      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">Trung tâm trợ giúp</span>
      </nav>

      <header className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1 text-xs font-semibold text-brand-strong">
          <LifeBuoy className="size-3.5" /> Trung tâm trợ giúp AnCư
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Chúng tôi có thể giúp gì cho bạn?
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Tra cứu nhanh hướng dẫn tìm nhà bằng AI, đăng tin xác thực, quản lý tài khoản môi giới, thanh toán dịch vụ và quyền bảo vệ dữ liệu cá nhân.
        </p>
      </header>

      <FaqBrowser items={FAQ_ITEMS} />

      {/* Quick support links */}
      <section className="mt-14 grid gap-4 md:grid-cols-3">
        <Link
          href="/cam-nang"
          className="group rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card transition hover:border-brand/40"
        >
          <BookOpen className="size-6 text-brand" />
          <h2 className="mt-3 text-base font-bold group-hover:text-brand-strong">Cẩm nang &amp; Pháp lý BĐS</h2>
          <p className="mt-1 text-sm text-muted">
            Hướng dẫn chi tiết quy trình mua bán, kiểm tra quy hoạch, thuế phí sang tên {CURRENT_YEAR}.
          </p>
        </Link>

        <Link
          href="/giai-quyet-khieu-nai"
          className="group rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card transition hover:border-brand/40"
        >
          <ShieldCheck className="size-6 text-brand" />
          <h2 className="mt-3 text-base font-bold group-hover:text-brand-strong">Báo cáo &amp; Khiếu nại</h2>
          <p className="mt-1 text-sm text-muted">
            Quy trình 4 bước xử lý tin ảo, hoàn phí dịch vụ và bảo vệ quyền lợi người mua nhà.
          </p>
        </Link>

        <Link
          href="/lien-he"
          className="group rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/45 p-6 shadow-card transition hover:border-brand"
        >
          <MessageSquareText className="size-6 text-brand-strong" />
          <h2 className="mt-3 text-base font-bold text-brand-strong">Chưa thấy câu trả lời?</h2>
          <p className="mt-1 text-sm text-foreground/80">
            Gửi tin nhắn trực tiếp cho đội ngũ CSKH AnCư — phản hồi trong 2–4 giờ làm việc.
          </p>
        </Link>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] border border-border bg-surface px-6 py-5 shadow-card">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand-strong">
            <Phone className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold">Cần hỗ trợ khẩn cấp qua điện thoại?</p>
            <p className="text-xs text-muted">Hotline 1900 6868 · Hoạt động 08:00 – 20:00 tất cả các ngày trong tuần</p>
          </div>
        </div>
        <Link
          href="/lien-he"
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
        >
          Liên hệ ngay
        </Link>
      </div>
    </div>
  );
}
