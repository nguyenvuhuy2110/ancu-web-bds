"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Home, Loader2, MapPin, Mic, MicOff, Sparkles } from "lucide-react";
import type { SuggestionItem } from "@/app/api/suggest/route";
import { NAV_LABELS, useLocale, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const EXAMPLES: Record<Locale, readonly string[]> = {
  vi: [
    "Căn hộ 2PN Quận 7 dưới 9 tỷ",
    "Biệt thự hồ bơi Thảo Điền",
    "Thuê căn hộ gần Metro số 1",
    "Căn hộ view biển Đà Nẵng",
    "Nhà phố Cầu Giấy có thang máy",
  ],
  en: [
    "2BR apartment in District 7 under 9B VND",
    "Pool villa in Thao Dien",
    "Rent condo near Metro Line 1",
    "Ocean-view apartment in Da Nang",
    "Townhouse with elevator in Cau Giay",
  ],
};

const QUICK_CHIPS: readonly { vi: string; en: string; query: string }[] = [
  {
    vi: "Căn hộ 2PN Quận 7 dưới 9 tỷ",
    en: "2BR District 7 < 9B VND",
    query: "Căn hộ 2PN Quận 7 dưới 9 tỷ",
  },
  {
    vi: "Biệt thự hồ bơi Thảo Điền",
    en: "Pool Villa in Thao Dien",
    query: "Biệt thự hồ bơi Thảo Điền",
  },
  {
    vi: "Thuê căn hộ gần Metro số 1",
    en: "Rent Condo near Metro Line 1",
    query: "Thuê căn hộ gần Metro số 1",
  },
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
type SpeechCtor = new () => SpeechRecognitionLike;

const noopSubscribe = () => () => {};
function hasSpeechApi() {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function AiSearchBox({
  defaultValue = "",
  size = "lg",
  tone = "surface",
}: {
  defaultValue?: string;
  size?: "lg" | "md";
  tone?: "surface" | "hero" | "spatial-dark";
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const [value, setValue] = useState(defaultValue);
  const [placeholder, setPlaceholder] = useState(0);
  const [listening, setListening] = useState(false);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const voiceSupported = useSyncExternalStore(noopSubscribe, hasSpeechApi, () => false);
  const [pending, startTransition] = useTransition();
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setPlaceholder((p) => (p + 1) % EXAMPLES.vi.length), 3600);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!focused) return;
    const onOutside = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [focused]);

  useEffect(() => {
    if (!focused) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(value.trim())}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d: { items?: SuggestionItem[] }) => {
          setSuggestions(d.items ?? []);
          setHighlightIdx(-1);
        })
        .catch(() => {});
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, focused]);

  function submit(query: string) {
    setFocused(false);
    const q = query.trim();
    startTransition(() => {
      router.push(q ? `/tim-kiem?q=${encodeURIComponent(q)}` : "/tim-kiem");
    });
  }

  function navigateSuggestion(item: SuggestionItem) {
    setFocused(false);
    startTransition(() => router.push(item.href));
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = locale === "en" ? "en-US" : "vi-VN";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      finalText = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(" ");
      setValue(finalText);
    };
    rec.onend = () => {
      setListening(false);
      if (finalText) submit(finalText);
    };
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  const lg = size === "lg";
  const isVi = locale === "vi";
  const isHeroGlass = tone === "hero" || tone === "spatial-dark";
  const showDropdown = focused && suggestions.length > 0;
  const inputId = `ai-search-${size}`;
  const listId = `ai-suggest-${size}`;

  return (
    <div ref={boxRef} className={cn("relative w-full", showDropdown ? "z-50" : "z-30")}>
      <div className="relative z-50">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (highlightIdx >= 0 && suggestions[highlightIdx]) {
              navigateSuggestion(suggestions[highlightIdx]);
            } else {
              submit(value);
            }
          }}
          className={cn(
            "group relative flex items-center gap-2.5 backdrop-blur-2xl transition-all duration-300",
            isHeroGlass
              ? "rounded-full border border-white/25 bg-[#0C111C]/86 text-white shadow-[0_24px_60px_-14px_rgba(0,0,0,0.62)] focus-within:border-white/50 focus-within:bg-[#0C111C]/94 focus-within:ring-4 focus-within:ring-white/15"
              : "rounded-full border border-border bg-surface text-foreground shadow-card focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15",
            lg ? "p-2 pl-3 sm:pl-3.5" : "p-1.5 pl-3",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "grid shrink-0 place-items-center rounded-full transition-transform duration-300 group-focus-within:scale-105",
              isHeroGlass
                ? "border border-[#E6C075]/40 bg-[#231B0F] text-[#F2D18C]"
                : "border border-brand/30 bg-brand-soft text-brand-strong",
              lg ? "size-10" : "size-8",
            )}
          >
            <Sparkles className={cn(lg ? "size-4" : "size-3.5")} />
          </span>

          <label htmlFor={inputId} className="sr-only">
            {NAV_LABELS[locale].searchPlaceholder}
          </label>
          <input
            id={inputId}
            name="q"
            data-ai-search-input=""
            suppressHydrationWarning
            data-lpignore="true"
            data-1p-ignore="true"
            value={value}
            onFocus={() => setFocused(true)}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (!showDropdown) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlightIdx((i) => Math.min(suggestions.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightIdx((i) => Math.max(-1, i - 1));
              } else if (e.key === "Escape") {
                setFocused(false);
              }
            }}
            placeholder={
              listening
                ? isVi
                  ? "Đang nghe… hãy nói nhu cầu của bạn"
                  : "Listening… describe your ideal home"
                : EXAMPLES[locale][placeholder]
            }
            className={cn(
              "min-w-0 flex-1 border-0 bg-transparent outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0",
              isHeroGlass
                ? "text-white placeholder:text-slate-300"
                : "text-foreground placeholder:text-muted",
              lg ? "py-2 text-sm sm:text-base" : "py-1.5 text-sm",
            )}
            autoComplete="off"
            enterKeyHint="search"
            role="combobox"
            aria-controls={listId}
            aria-expanded={showDropdown}
            aria-autocomplete="list"
          />

          {voiceSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={
                listening
                  ? isVi
                    ? "Dừng ghi âm"
                    : "Stop voice input"
                  : isVi
                    ? "Tìm bằng giọng nói"
                    : "Voice search"
              }
              className={cn(
                "grid shrink-0 cursor-pointer place-items-center rounded-full transition duration-200",
                lg ? "size-10" : "size-8",
                listening
                  ? "animate-pulse bg-danger text-white"
                  : isHeroGlass
                    ? "text-slate-300 hover:bg-white/10 hover:text-white"
                    : "text-muted hover:bg-surface-2 hover:text-foreground",
              )}
            >
              {listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
            </button>
          )}

          <button
            type="submit"
            aria-label={NAV_LABELS[locale].searchBtn}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full font-semibold text-white shadow-card transition duration-200 active:scale-[0.98]",
              isHeroGlass
                ? "bg-[#855818] ring-1 ring-inset ring-white/20 hover:bg-[#6C4611]"
                : "bg-brand hover:bg-brand-strong",
              lg ? "h-11 px-4 text-sm sm:px-5" : "h-9 px-4 text-sm",
            )}
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
            <span className="hidden sm:inline">{NAV_LABELS[locale].searchBtn}</span>
          </button>
        </form>

        {/* Dropdown Autocomplete Dự án · Khu vực · Tin đăng */}
        {showDropdown && (
          <ul
            id={listId}
            role="listbox"
            aria-label={isVi ? "Gợi ý tìm kiếm nhanh" : "Quick search suggestions"}
            className="absolute inset-x-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-border bg-surface p-2 text-left text-foreground shadow-2xl ring-1 ring-black/10 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border"
          >
            {suggestions.map((s, idx) => {
              const Icon = s.kind === "project" ? Building2 : s.kind === "location" ? MapPin : Home;
              return (
                <li key={`${s.kind}-${s.href}`} role="option" aria-selected={idx === highlightIdx}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      navigateSuggestion(s);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition duration-150",
                      idx === highlightIdx ? "bg-brand-soft text-brand-strong" : "hover:bg-surface-2",
                    )}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/80 bg-surface-2 text-brand">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{s.label}</span>
                      <span className="block truncate text-xs text-muted">{s.sublabel}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {lg && (
        <div
          className={cn(
            "relative z-10 mt-3.5 flex flex-wrap items-center gap-2",
            isHeroGlass ? "justify-center" : "justify-start",
          )}
        >
          {QUICK_CHIPS.map((chip) => {
            const chipLabel = isVi ? chip.vi : chip.en;
            return (
              <button
                key={chip.query}
                type="button"
                onClick={() => {
                  setValue(chipLabel);
                  submit(chip.query);
                }}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition duration-200",
                  isHeroGlass
                    ? "border border-white/25 bg-[#0C111C]/82 text-white backdrop-blur-md hover:border-white/55 hover:bg-[#172133]"
                    : "border border-border bg-surface text-foreground hover:border-brand/50 hover:bg-surface-2",
                )}
              >
                {chipLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
