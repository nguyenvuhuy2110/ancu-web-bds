"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  Building2,
  Calculator,
  Compass,
  FileSignature,
  Flame,
  Globe,
  Home,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Plus,
  ScanLine,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { CURRENT_YEAR } from "@/lib/current-time";
import { useLocale } from "@/lib/i18n";
import { cn, normalizeText } from "@/lib/utils";

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  category: string;
  keywords?: string;
  icon: typeof Search;
  href?: string;
  action?: () => void;
}

interface SuggestApiResult {
  items?: { label: string; sublabel?: string; href: string; kind: "project" | "location" | "listing" }[];
}

const OPEN_EVENT = "ancu:open-command";

export function CommandPaletteTrigger() {
  const { locale } = useLocale();
  const isEn = locale === "en";

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      aria-label={isEn ? "Quick search (Ctrl+K)" : "Mở tìm kiếm nhanh (Ctrl+K)"}
      title={isEn ? "Quick search (Ctrl+K)" : "Tìm nhanh tính năng & nhà đất (Ctrl+K)"}
      className="hidden size-9 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground md:grid"
    >
      <Search className="size-4" />
    </button>
  );
}

export function CommandPalette() {
  const router = useRouter();
  const { locale, toggle: toggleLocale } = useLocale();
  const isVi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteItems, setRemoteItems] = useState<CommandItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setActiveIndex(0);
            setRemoteItems([]);
          }
          return next;
        });
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    function onOpen() {
      setQuery("");
      setActiveIndex(0);
      setRemoteItems([]);
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  // Debounced live search qua /api/suggest khi người dùng gõ từ khoá
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as SuggestApiResult;
        const mapped: CommandItem[] = (data.items ?? []).slice(0, 5).map((item, idx) => ({
          id: `remote-${idx}-${item.href}`,
          label: item.label,
          hint: item.sublabel ?? (isVi ? "Kết quả gợi ý" : "Suggested result"),
          category: isVi ? "Gợi ý trực tiếp" : "Live Results",
          icon: item.kind === "project" ? Building2 : Home,
          href: item.href,
        }));
        setRemoteItems(mapped);
      } catch {
        /* huỷ request khi người dùng tiếp tục gõ */
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query, isVi]);

  const staticCommands = useMemo<CommandItem[]>(
    () => [
      {
        id: "search",
        label: isVi ? "Tìm nhà bằng AI & Bản đồ 3D" : "AI Property Search & 3D Map",
        hint: "/tim-kiem",
        category: isVi ? "Khám phá" : "Explore",
        icon: Search,
        href: "/tim-kiem",
      },
      {
        id: "avm",
        label: isVi ? "AI Định giá nhà đất trực tuyến (AVM)" : "Online AI Property Valuation (AVM)",
        hint: "/dinh-gia",
        category: isVi ? "Công cụ AI" : "AI Tools",
        icon: Sparkles,
        href: "/dinh-gia",
      },
      {
        id: "finance",
        label: isVi
          ? "Tính Thuế phí sang tên & Mô phỏng ROI 5 năm"
          : "Transfer Tax Calculator & 5-Year ROI Simulator",
        hint: "/cong-cu?tab=finance",
        category: isVi ? "Công cụ AI" : "AI Tools",
        icon: Calculator,
        href: "/cong-cu?tab=finance",
      },
      {
        id: "fengshui",
        label: isVi
          ? "Tra cứu Phong thủy Bát Trạch & Lọc nhà hợp mệnh"
          : "Bat Trach Feng Shui & Lucky Orientation Filter",
        hint: "/cong-cu?tab=fengshui",
        category: isVi ? "Công cụ AI" : "AI Tools",
        icon: Compass,
        href: "/cong-cu?tab=fengshui",
      },
      {
        id: "ocr",
        label: isVi
          ? "Soi & Đối chiếu Sổ hồng bằng Document AI (OCR)"
          : "Title Deed OCR Verification (Document AI)",
        hint: "/cong-cu",
        category: isVi ? "Pháp lý" : "Legal",
        icon: ScanLine,
        href: "/cong-cu",
      },
      {
        id: "contract",
        label: isVi
          ? "Tạo Hợp đồng đặt cọc ký số SHA-256"
          : "SHA-256 Digital Deposit Contract Generator",
        hint: "/cong-cu?tab=contract",
        category: isVi ? "Pháp lý" : "Legal",
        icon: FileSignature,
        href: "/cong-cu?tab=contract",
      },
      {
        id: "market",
        label: isVi
          ? `Bản đồ Heatmap giá & Báo cáo thị trường ${CURRENT_YEAR}`
          : `Price Heatmap & ${CURRENT_YEAR} Market Intelligence`,
        hint: "/thi-truong",
        category: isVi ? "Thị trường" : "Market",
        icon: Flame,
        href: "/thi-truong",
      },
      {
        id: "projects",
        label: isVi ? "Dự án bất động sản tâm điểm" : "Iconic Real Estate Developments",
        hint: "/du-an",
        category: isVi ? "Khám phá" : "Explore",
        icon: Building2,
        href: "/du-an",
      },
      {
        id: "compare",
        label: isVi ? "Bảng so sánh bất động sản song song" : "Side-by-Side Property Comparison",
        hint: "/so-sanh",
        category: isVi ? "Tiện ích" : "Utilities",
        icon: ArrowLeftRight,
        href: "/so-sanh",
      },
      {
        id: "crm",
        label: isVi
          ? "Quản trị CRM, Kiểm duyệt tin & Lead AI"
          : "CRM Pipeline, Moderation & AI Lead Scoring",
        hint: "/quan-ly",
        category: isVi ? "Môi giới" : "Agents",
        icon: LayoutDashboard,
        href: "/quan-ly",
      },
      {
        id: "chat",
        label: isVi
          ? "Hộp thư trực tiếp & Trợ lý Môi giới AI 24/7"
          : "Direct Inbox & 24/7 AI Broker Assistant",
        hint: "/tin-nhan",
        category: isVi ? "Môi giới" : "Agents",
        icon: MessageSquare,
        href: "/tin-nhan",
      },
      {
        id: "post",
        label: isVi
          ? "Đăng tin bất động sản mới (AI chấm điểm)"
          : "Post a New Listing (AI Quality Score)",
        hint: "/dang-tin",
        category: isVi ? "Môi giới" : "Agents",
        icon: Plus,
        href: "/dang-tin",
      },
      {
        id: "guides",
        label: isVi
          ? `Cẩm nang pháp lý & Dòng tiền cho thuê ${CURRENT_YEAR}`
          : `Legal Guides & Rental Yield Insights ${CURRENT_YEAR}`,
        hint: "/cam-nang",
        category: isVi ? "Kiến thức" : "Guides",
        icon: TrendingUp,
        href: "/cam-nang",
      },
      {
        id: "theme",
        label: isVi ? "Đổi giao diện Sáng / Tối (Dark Mode)" : "Toggle Light / Dark Mode",
        hint: isVi ? "Giao diện" : "Appearance",
        category: isVi ? "Cài đặt" : "Settings",
        icon: Moon,
        action: () => {
          const isDark =
            document.documentElement.dataset.theme === "dark" ||
            (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
          const next = isDark ? "light" : "dark";
          document.documentElement.dataset.theme = next;
          localStorage.setItem("ancu:theme", next);
        },
      },
      {
        id: "locale",
        label: isVi ? "Chuyển ngôn ngữ sang Tiếng Anh (EN)" : "Switch language to Vietnamese (VI)",
        hint: locale.toUpperCase(),
        category: isVi ? "Cài đặt" : "Settings",
        icon: Globe,
        action: toggleLocale,
      },
      {
        id: "author-nguyenvuhuy",
        label: "AnCư Spatial Realty · by NguyenVuHuy",
        hint: isVi
          ? "Tác giả & Kiến trúc hệ thống (/gioi-thieu#tac-gia)"
          : "Creator & System Architecture (/gioi-thieu#tac-gia)",
        category: isVi ? "Tác giả" : "Creator",
        keywords: "nguyenvuhuy nguyen vu huy huy author tac gia tác giả creator brand signature credit",
        icon: Award,
        href: "/gioi-thieu#tac-gia",
      },
    ],
    [isVi, locale, toggleLocale],
  );

  const visibleItems = useMemo(() => {
    const q = normalizeText(query.trim());
    const matchedStatic = q
      ? staticCommands.filter((c) =>
          normalizeText(`${c.label} ${c.category} ${c.hint} ${c.keywords ?? ""}`).includes(q),
        )
      : staticCommands.slice(0, 8);
    const live = query.trim().length >= 2 ? remoteItems : [];
    const fallbackSearch: CommandItem[] = q
      ? [
          {
            id: "ai-search-fallback",
            label: isVi ? `Tìm bằng AI: “${query.trim()}”` : `AI Search: “${query.trim()}”`,
            hint: isVi ? "Mở trang kết quả /tim-kiem" : "Open results at /tim-kiem",
            category: isVi ? "Tìm kiếm AI" : "AI Search",
            icon: Sparkles,
            href: `/tim-kiem?q=${encodeURIComponent(query.trim())}`,
          },
        ]
      : [];
    return [...live, ...matchedStatic, ...fallbackSearch];
  }, [query, staticCommands, remoteItems, isVi]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, visibleItems.length - 1));

  function execute(item: CommandItem) {
    setOpen(false);
    if (item.action) {
      item.action();
    } else if (item.href) {
      router.push(item.href);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVi ? "Tìm kiếm nhanh AnCư" : "AnCư Quick Search"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="size-5 shrink-0 text-brand" />
          <input
            ref={inputRef}
            name="commandQuery"
            suppressHydrationWarning
            data-lpignore="true"
            data-1p-ignore="true"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              if (e.target.value.trim().length < 2) setRemoteItems([]);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(visibleItems.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && visibleItems[clampedIndex]) {
                e.preventDefault();
                execute(visibleItems[clampedIndex]);
              }
            }}
            placeholder={
              isVi
                ? "Gõ để mở nhanh tính năng, định giá, phong thủy, hoặc tìm nhà…"
                : "Type to jump to tools, valuation, feng shui, or search homes…"
            }
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={isVi ? "Đóng tìm kiếm nhanh" : "Close quick search"}
            className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <ul className="max-h-[55vh] divide-y divide-border/50 overflow-y-auto p-2">
          {visibleItems.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === clampedIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition",
                    active ? "bg-brand-soft/70 text-foreground" : "hover:bg-surface-2/60",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg",
                      active ? "bg-brand text-white" : "bg-surface-2 text-muted",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.label}</p>
                    <p className="truncate text-xs text-muted">{item.hint}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                    {item.category}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between border-t border-border bg-surface-2/40 px-4 py-2 text-[11px] text-muted">
          <span>
            {isVi
              ? "↑↓ di chuyển · Enter chọn · Esc đóng"
              : "↑↓ navigate · Enter select · Esc close"}
          </span>
          <span className="font-mono font-semibold">Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
