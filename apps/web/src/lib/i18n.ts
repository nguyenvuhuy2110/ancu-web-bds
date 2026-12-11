"use client";

import { useCallback, useSyncExternalStore } from "react";
import { CURRENT_QUARTER_LABEL, CURRENT_YEAR } from "./current-time";
import type { PropertyType } from "./types";

export type Locale = "vi" | "en";

const KEY = "ancu:locale";
const listeners = new Set<() => void>();
let cache: Locale | null = null;

function read(): Locale {
  if (cache) return cache;
  try {
    const v = localStorage.getItem(KEY);
    cache = v === "en" ? "en" : "vi";
  } catch {
    cache = "vi";
  }
  return cache;
}

function write(locale: Locale) {
  cache = locale;
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
  document.documentElement.lang = locale;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      document.documentElement.lang = read();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribe, read, () => "vi" as Locale);
  const toggle = useCallback(() => write(read() === "vi" ? "en" : "vi"), []);
  return { locale, toggle, setLocale: write };
}

export const NAV_LABELS: Record<Locale, Record<string, string>> = {
  vi: {
    buy: "Mua bán",
    rent: "Cho thuê",
    projects: "Dự án",
    valuation: "Định giá AI",
    market: "Thị trường",
    tools: "Công cụ",
    pricing: "Bảng giá",
    post: "Đăng tin",
    searchBtn: "Tìm với AI",
    searchPlaceholder: "Mô tả căn nhà bạn muốn tìm…",
  },
  en: {
    buy: "Buy",
    rent: "Rent",
    projects: "Projects",
    valuation: "AI Valuation",
    market: "Market",
    tools: "Legal Tools",
    pricing: "Pricing",
    post: "Post Ad",
    searchBtn: "AI Search",
    searchPlaceholder: "Describe your dream home in Vietnam…",
  },
};

export interface UiCopyDictionary {
  home: {
    heroBadge: string;
    heroHeadlinePrefix: string;
    heroHeadlineHighlight: string;
    heroSubtitle: string;
    categories: {
      canHo: string;
      nhaPho: string;
      bietThu: string;
      datNen: string;
      vanPhong: string;
      choThue: string;
    };
    sections: {
      featured: { eyebrow: string; title: string; action: string };
      projects: { eyebrow: string; title: string; action: string };
      cities: { eyebrow: string; title: string; explore: string };
      features: { eyebrow: string; title: string };
    };
    features: {
      voiceSearch: { title: string; desc: string };
      valuation: { title: string; desc: string };
      verified: { title: string; desc: string };
      tour3d: { title: string; desc: string };
    };
    cta: {
      title: string;
      subtitle: string;
      primary: string;
      secondary: string;
    };
    projectMeta: {
      listingsSuffix: string;
      referencePrice: string;
      fromPrefix: string;
    };
    cityMeta: {
      listingsSuffix: string;
      avgApartmentPrefix: string;
    };
    emptyStates: {
      featuredTitle: string;
      featuredDesc: string;
      featuredPrimary: string;
      featuredSecondary: string;
      projectsTitle: string;
      projectsDesc: string;
      projectsPrimary: string;
      projectsSecondary: string;
    };
  };
  listingCard: {
    forSale: string;
    forRent: string;
    verified: string;
    verifiedAria: string;
    photos: string;
    propertyTypes: Record<PropertyType, string>;
  };
  footer: {
    tagline: string;
    ecosystemTitle: string;
    supportTitle: string;
    cityPrefix: string;
    copyright: string;
    craftedPill: string;
    craftedPillAria: string;
    demoNotice: string;
    mapCta: string;
    mapLink: string;
    compliance: string;
    ecosystemLinks: Record<string, string>;
    supportLinks: Record<string, string>;
  };
}

export const UI_COPY: Record<Locale, UiCopyDictionary> = {
  vi: {
    home: {
      heroBadge: `Nền tảng bất động sản AI-first ${CURRENT_YEAR}`,
      heroHeadlinePrefix: "Tìm tổ ấm chỉ bằng ",
      heroHeadlineHighlight: "một câu nói",
      heroSubtitle: `Mô tả căn nhà mơ ước bằng ngôn ngữ tự nhiên. AI hiểu nhu cầu, lọc tin xác thực, định giá tức thì và cập nhật thị trường ${CURRENT_YEAR} theo thời gian thực.`,
      categories: {
        canHo: "Căn hộ",
        nhaPho: "Nhà phố",
        bietThu: "Biệt thự",
        datNen: "Đất nền",
        vanPhong: "Văn phòng",
        choThue: "Cho thuê",
      },
      sections: {
        featured: {
          eyebrow: `Tuyển chọn ${CURRENT_YEAR}`,
          title: "Bất động sản nổi bật",
          action: "Xem tất cả",
        },
        projects: {
          eyebrow: "Chủ đầu tư uy tín",
          title: "Dự án bất động sản tâm điểm",
          action: "Tất cả dự án",
        },
        cities: {
          eyebrow: "Khám phá",
          title: "Nhà đất theo thành phố",
          explore: "Khám phá",
        },
        features: {
          eyebrow: "Khác biệt",
          title: "Trải nghiệm bất động sản thế hệ mới",
        },
      },
      features: {
        voiceSearch: {
          title: "Tìm bằng câu nói",
          desc: "Gõ hoặc nói “căn 2PN gần trường quốc tế, dưới 9 tỷ” – AI tự hiểu và lọc giúp bạn.",
        },
        valuation: {
          title: "Định giá AI & Dữ liệu trực tiếp",
          desc: `So sánh giá rao với mặt bằng ${CURRENT_QUARTER_LABEL} và diễn biến 6 quý gần nhất theo khu vực.`,
        },
        verified: {
          title: "Tin đã xác thực",
          desc: "Môi giới có chứng chỉ hành nghề, chủ tin xác minh eKYC, chống tin ảo & kiểm định Sổ hồng.",
        },
        tour3d: {
          title: "Mô hình 3D WebGL & Tour 360°",
          desc: "Khám phá toà tháp 3D, mặt bằng cắt lớp Dollhouse và không gian 360° sắc nét ngay trên trình duyệt.",
        },
      },
      cta: {
        title: "Bạn có nhà cần bán hoặc cho thuê?",
        subtitle: `Đăng tin trong 2 phút – AI viết mô tả, gợi ý giá chuẩn ${CURRENT_YEAR} và kết nối đúng người mua. Môi giới có CRM quản lý khách hàng tích hợp.`,
        primary: "Đăng tin miễn phí",
        secondary: `Xem báo cáo thị trường ${CURRENT_YEAR}`,
      },
      projectMeta: {
        listingsSuffix: "tin đang rao",
        referencePrice: "Giá tham khảo",
        fromPrefix: "Từ",
      },
      cityMeta: {
        listingsSuffix: "tin đăng",
        avgApartmentPrefix: "Căn hộ TB",
      },
      emptyStates: {
        featuredTitle: "Chưa có bất động sản nổi bật nào",
        featuredDesc:
          "Sàn đang ở trạng thái khởi tạo sạch. Hãy đăng tin mua bán hoặc cho thuê đầu tiên — AI hỗ trợ viết mô tả và gợi ý giá ngay lập tức.",
        featuredPrimary: "Đăng tin đầu tiên",
        featuredSecondary: "Mở trang tìm kiếm",
        projectsTitle: "Chưa có dự án bất động sản nào được công bố",
        projectsDesc:
          "Chủ đầu tư hoặc Quản trị viên có thể khởi tạo dự án mới kèm bảng hàng, tiến độ bàn giao và pháp lý trong cổng Quản trị.",
        projectsPrimary: "Quản lý & Thêm dự án",
        projectsSecondary: "Đăng tin bất động sản",
      },
    },
    listingCard: {
      forSale: "Mua bán",
      forRent: "Cho thuê",
      verified: "Đã xác thực",
      verifiedAria: "Tin đã xác thực",
      photos: "ảnh",
      propertyTypes: {
        "can-ho": "Căn hộ",
        "nha-pho": "Nhà phố",
        "biet-thu": "Biệt thự",
        "dat-nen": "Đất nền",
        "van-phong": "Văn phòng",
      },
    },
    footer: {
      tagline: `Nền tảng bất động sản AI-first ${CURRENT_YEAR}: tìm nhà bằng ngôn ngữ tự nhiên, mô hình 3D WebGL, định giá AI & pháp lý minh bạch.`,
      ecosystemTitle: "Hệ sinh thái AnCư",
      supportTitle: "Hỗ trợ & Pháp lý",
      cityPrefix: "Nhà đất ",
      copyright: `© ${CURRENT_YEAR} AnCư · Thiết kế & phát triển bởi NguyenVuHuy.`,
      craftedPill: "by NguyenVuHuy",
      craftedPillAria: "by NguyenVuHuy — Xem trang tác giả & kiến trúc hệ thống AnCư",
      demoNotice: "Dữ liệu trong bản demo là dữ liệu mẫu.",
      mapCta: "Khám phá Bản đồ 3D",
      mapLink: "Bản đồ 3D bất động sản trực tuyến",
      compliance: `Tuân thủ khung pháp lý BĐS hiện hành ${CURRENT_YEAR} (Luật KD BĐS 2023, Luật Đất đai 2024, Luật Giao dịch điện tử & bảo vệ dữ liệu cá nhân).`,
      ecosystemLinks: {
        "/du-an": "Dự án bất động sản",
        "/dinh-gia": "AI Định giá nhà đất trực tuyến",
        "/thi-truong": `Báo cáo thị trường trực tiếp ${CURRENT_YEAR}`,
        "/moi-gioi": "Danh bạ Môi giới xác thực",
        "/cong-cu": "Soi Sổ hồng & Hợp đồng ký số",
        "/cam-nang": `Cẩm nang & Pháp lý BĐS ${CURRENT_YEAR}`,
        "/bang-gia": "Bảng giá VIP & Môi giới Pro",
        "/tin-nhan": "Hộp thư trực tiếp",
      },
      supportLinks: {
        "/gioi-thieu": "Giới thiệu AnCư",
        "/tro-giup": "Trung tâm trợ giúp (FAQ)",
        "/lien-he": "Liên hệ & Hỗ trợ",
        "/quy-che-hoat-dong": "Quy chế hoạt động",
        "/chinh-sach-bao-mat": "Chính sách bảo mật",
        "/dieu-khoan-su-dung": "Điều khoản sử dụng",
        "/giai-quyet-khieu-nai": "Giải quyết khiếu nại",
      },
    },
  },
  en: {
    home: {
      heroBadge: `AI-first Real Estate Platform ${CURRENT_YEAR}`,
      heroHeadlinePrefix: "Find your dream home ",
      heroHeadlineHighlight: "in one sentence",
      heroSubtitle: `Describe your ideal property in natural language. AI filters verified listings, estimates fair market value, and tracks live ${CURRENT_YEAR} market trends.`,
      categories: {
        canHo: "Apartments",
        nhaPho: "Townhouses",
        bietThu: "Villas",
        datNen: "Land Plots",
        vanPhong: "Offices",
        choThue: "For Rent",
      },
      sections: {
        featured: {
          eyebrow: `${CURRENT_YEAR} Curated`,
          title: "Featured Properties",
          action: "View all",
        },
        projects: {
          eyebrow: "Trusted Developers",
          title: "Spotlight Developments",
          action: "All projects",
        },
        cities: {
          eyebrow: "Explore",
          title: "Real Estate by City",
          explore: "Explore",
        },
        features: {
          eyebrow: "Why AnCư",
          title: "Next-generation real estate experience",
        },
      },
      features: {
        voiceSearch: {
          title: "Natural-language search",
          desc: "Type or speak “2BR condo near international schools under 9B VND” — AI filters automatically.",
        },
        valuation: {
          title: "AI Valuation & Live Comps",
          desc: `Benchmark asking prices against live ${CURRENT_QUARTER_LABEL} comps and 6-quarter district price trends.`,
        },
        verified: {
          title: "Verified listings",
          desc: "Licensed agents with eKYC verification and legal title checks to eliminate fake ads.",
        },
        tour3d: {
          title: "3D WebGL Models & 360° Tours",
          desc: "Explore 3D residential towers, interactive dollhouse floor plans, and immersive 360° scenes.",
        },
      },
      cta: {
        title: "Have a property to sell or lease?",
        subtitle: `Publish in 2 minutes — AI drafts descriptions, suggests ${CURRENT_YEAR} pricing, and connects qualified buyers with an integrated Agent CRM.`,
        primary: "Post Free Listing",
        secondary: `Explore ${CURRENT_YEAR} Market Report`,
      },
      projectMeta: {
        listingsSuffix: "active listings",
        referencePrice: "Reference price",
        fromPrefix: "From",
      },
      cityMeta: {
        listingsSuffix: "listings",
        avgApartmentPrefix: "Avg condo",
      },
      emptyStates: {
        featuredTitle: "No featured listings yet",
        featuredDesc:
          "This workspace booted cleanly with zero sample data. Publish the first sale or rental listing with AI copywriting and instant price suggestions.",
        featuredPrimary: "Post First Listing",
        featuredSecondary: "Open Search",
        projectsTitle: "No developments published yet",
        projectsDesc:
          "Developers or platform administrators can publish new projects with unit matrices, handover timelines, and legal milestones in Admin Portal.",
        projectsPrimary: "Manage & Add Projects",
        projectsSecondary: "Post a Listing",
      },
    },
    listingCard: {
      forSale: "For Sale",
      forRent: "For Rent",
      verified: "Verified",
      verifiedAria: "Verified listing",
      photos: "photos",
      propertyTypes: {
        "can-ho": "Apartment",
        "nha-pho": "Townhouse",
        "biet-thu": "Villa",
        "dat-nen": "Land",
        "van-phong": "Office",
      },
    },
    footer: {
      tagline: `AI-first Vietnam real estate platform ${CURRENT_YEAR}: natural-language search, 3D WebGL experiences, instant AI valuation & transparent legal checks.`,
      ecosystemTitle: "AnCư Ecosystem",
      supportTitle: "Support & Legal",
      cityPrefix: "Properties in ",
      copyright: `© ${CURRENT_YEAR} AnCư · Crafted by NguyenVuHuy.`,
      craftedPill: "by NguyenVuHuy",
      craftedPillAria: "View creator profile & AnCư system architecture by NguyenVuHuy",
      demoNotice: "Demo build displays sample market data.",
      mapCta: "Explore 3D Map",
      mapLink: "Interactive 3D Property Map",
      compliance: `Compliant with Vietnam's ${CURRENT_YEAR} Real Estate & Land Law framework, E-Transactions Law & Personal Data Protection.`,
      ecosystemLinks: {
        "/du-an": "Real Estate Projects",
        "/dinh-gia": "Online AI Valuation",
        "/thi-truong": `Live ${CURRENT_YEAR} Market Reports`,
        "/moi-gioi": "Verified Agent Directory",
        "/cong-cu": "Title OCR & Digital Contracts",
        "/cam-nang": `${CURRENT_YEAR} Real Estate & Legal Guides`,
        "/bang-gia": "VIP & Agent Pro Pricing",
        "/tin-nhan": "Direct Messages",
      },
      supportLinks: {
        "/gioi-thieu": "About AnCư",
        "/tro-giup": "Help Center (FAQ)",
        "/lien-he": "Contact & Support",
        "/quy-che-hoat-dong": "Operating Regulations",
        "/chinh-sach-bao-mat": "Privacy Policy",
        "/dieu-khoan-su-dung": "Terms of Use",
        "/giai-quyet-khieu-nai": "Dispute Resolution",
      },
    },
  },
};

/** Chuỗi giao diện dùng chung (khung trang: tab bar, cookie, so sánh, thông báo, tài khoản, 404, lỗi) */
export interface ChromeCopyDictionary {
  skipToContent: string;
  mobileTabs: { nav: string; home: string; search: string; post: string; map: string; saved: string };
  header: { crm: string; inbox: string; inboxTitle: string; compare: string; saved: string; savedTitle: string };
  theme: { toLight: string; toDark: string; lightTitle: string; darkTitle: string };
  cookie: {
    aria: string;
    title: string;
    body: string;
    policy: string;
    acceptAll: string;
    essentialOnly: string;
  };
  compare: { aria: string; remove: (title: string) => string; clear: string; action: string };
  notifications: {
    label: string;
    unreadTitle: (n: number) => string;
    unreadSr: string;
    recent: string;
    newBadge: (n: number) => string;
    markAll: string;
    empty: string;
    viewAll: string;
  };
  account: {
    accountOf: (name: string) => string;
    roles: Record<"user" | "agent" | "moderator" | "admin", string>;
    profile: string;
    myListings: string;
    notifications: string;
    payments: string;
    crm: string;
    admin: string;
    saved: string;
    logout: string;
  };
  notFound: { title: string; body: string; home: string; search: string };
  error: {
    title: string;
    body: string;
    globalTitle: string;
    globalBody: string;
    digest: string;
    retry: string;
    home: string;
  };
}

export const CHROME_COPY: Record<Locale, ChromeCopyDictionary> = {
  vi: {
    skipToContent: "Bỏ qua tới nội dung chính",
    mobileTabs: {
      nav: "Điều hướng nhanh",
      home: "Trang chủ",
      search: "Tìm kiếm",
      post: "Đăng tin",
      map: "Bản đồ 3D",
      saved: "Đã lưu",
    },
    header: {
      crm: "CRM Môi giới",
      inbox: "Hộp thư trực tiếp",
      inboxTitle: "Hộp thư trực tiếp với môi giới",
      compare: "So sánh bất động sản",
      saved: "Tin đã lưu",
      savedTitle: "Tin & tìm kiếm đã lưu",
    },
    theme: {
      toLight: "Chuyển sang giao diện Sáng",
      toDark: "Chuyển sang giao diện Tối",
      lightTitle: "Giao diện Sáng",
      darkTitle: "Giao diện Tối",
    },
    cookie: {
      aria: "Tùy chọn cookie",
      title: "Tùy chọn Cookie & Quyền riêng tư",
      body: "AnCư sử dụng cookie thiết yếu để duy trì phiên đăng nhập và cookie trải nghiệm để lưu tìm kiếm, so sánh bất động sản theo Nghị định 13/2023/NĐ-CP.",
      policy: "Chính sách bảo mật",
      acceptAll: "Chấp nhận tất cả",
      essentialOnly: "Chỉ cookie thiết yếu",
    },
    compare: {
      aria: "Danh sách so sánh bất động sản",
      remove: (title) => `Bỏ ${title} khỏi so sánh`,
      clear: "Xoá tất cả bất động sản so sánh",
      action: "So sánh",
    },
    notifications: {
      label: "Thông báo",
      unreadTitle: (n) => `Thông báo (${n} chưa đọc)`,
      unreadSr: " chưa đọc",
      recent: "Thông báo gần đây",
      newBadge: (n) => `${n} mới`,
      markAll: "Đọc tất cả",
      empty: "Chưa có thông báo mới.",
      viewAll: "Xem tất cả thông báo",
    },
    account: {
      accountOf: (name) => `Tài khoản ${name}`,
      roles: {
        user: "Khách hàng",
        agent: "Môi giới xác thực",
        moderator: "Kiểm duyệt viên",
        admin: "Quản trị viên",
      },
      profile: "Tài khoản & Hồ sơ",
      myListings: "Tin của tôi",
      notifications: "Thông báo",
      payments: "Lịch sử thanh toán",
      crm: "CRM Môi giới",
      admin: "Cổng Quản trị",
      saved: "Tin & Tìm kiếm đã lưu",
      logout: "Đăng xuất",
    },
    notFound: {
      title: "Không tìm thấy trang",
      body: "Đường dẫn có thể đã thay đổi, bị gỡ hoặc không tồn tại. Hãy kiểm tra lại địa chỉ hoặc tiếp tục khám phá AnCư.",
      home: "Về trang chủ",
      search: "Tìm bất động sản",
    },
    error: {
      title: "Đã xảy ra sự cố tạm thời",
      body: "Trang không thể hiển thị lúc này. Bạn có thể thử tải lại hoặc quay về trang chủ AnCư.",
      globalTitle: "Hệ thống gặp sự cố ngoài ý muốn",
      globalBody:
        "Ứng dụng AnCư không thể tải trang này lúc này. Bạn vui lòng thử tải lại trang hoặc quay về trang chủ.",
      digest: "Mã lỗi tham chiếu",
      retry: "Thử lại",
      home: "Về trang chủ",
    },
  },
  en: {
    skipToContent: "Skip to main content",
    mobileTabs: {
      nav: "Quick navigation",
      home: "Home",
      search: "Search",
      post: "Post Ad",
      map: "3D Map",
      saved: "Saved",
    },
    header: {
      crm: "Agent CRM",
      inbox: "Direct messages",
      inboxTitle: "Direct messages with agents",
      compare: "Compare properties",
      saved: "Saved listings",
      savedTitle: "Saved listings & searches",
    },
    theme: {
      toLight: "Switch to light theme",
      toDark: "Switch to dark theme",
      lightTitle: "Light theme",
      darkTitle: "Dark theme",
    },
    cookie: {
      aria: "Cookie preferences",
      title: "Cookie & Privacy Preferences",
      body: "AnCư uses essential cookies to keep you signed in and experience cookies to remember searches and property comparisons, in line with Decree 13/2023/NĐ-CP.",
      policy: "Privacy Policy",
      acceptAll: "Accept all",
      essentialOnly: "Essential only",
    },
    compare: {
      aria: "Property comparison list",
      remove: (title) => `Remove ${title} from comparison`,
      clear: "Clear all compared properties",
      action: "Compare",
    },
    notifications: {
      label: "Notifications",
      unreadTitle: (n) => `Notifications (${n} unread)`,
      unreadSr: " unread",
      recent: "Recent notifications",
      newBadge: (n) => `${n} new`,
      markAll: "Mark all read",
      empty: "No new notifications.",
      viewAll: "View all notifications",
    },
    account: {
      accountOf: (name) => `Account ${name}`,
      roles: {
        user: "Customer",
        agent: "Verified agent",
        moderator: "Moderator",
        admin: "Administrator",
      },
      profile: "Account & Profile",
      myListings: "My listings",
      notifications: "Notifications",
      payments: "Payment history",
      crm: "Agent CRM",
      admin: "Admin Portal",
      saved: "Saved listings & searches",
      logout: "Sign out",
    },
    notFound: {
      title: "Page not found",
      body: "The link may have changed, been removed or never existed. Check the address or keep exploring AnCư.",
      home: "Back to home",
      search: "Search properties",
    },
    error: {
      title: "Something went wrong",
      body: "This page can't be displayed right now. Try reloading or head back to the AnCư home page.",
      globalTitle: "An unexpected error occurred",
      globalBody: "AnCư couldn't load this page right now. Please reload the page or return to the home page.",
      digest: "Error reference",
      retry: "Try again",
      home: "Back to home",
    },
  },
};

/** Lấy bộ chuỗi giao diện khung trang theo ngôn ngữ hiện tại */
export function useChromeCopy(): ChromeCopyDictionary {
  const { locale } = useLocale();
  return CHROME_COPY[locale];
}

/** Quy đổi xấp xỉ sang USD cho khách nước ngoài (1 USD ≈ 25.500 VND) */
export function formatUsdApprox(vnd: number): string {
  const usd = vnd / 25_500;
  if (usd >= 1_000_000) return `~$${(usd / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (usd >= 1_000) return `~$${Math.round(usd / 1_000)}K`;
  return `~$${Math.round(usd)}`;
}
