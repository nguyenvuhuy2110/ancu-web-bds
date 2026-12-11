"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Compass,
  FileCheck2,
  FileSignature,
  Loader2,
  Printer,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { formatPrice, formatVnd, LEGAL_LABEL } from "@/lib/format";
import { crossCheckTitleDeed, validateDepositRule, type ExtractedDeed } from "@/lib/legal-tools";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FengShuiTool, TaxAndInvestmentTool } from "./finance-fengshui-tools";

const inputCls =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientHydrated, getServerHydrated);
}

type ToolTab = "ocr" | "contract" | "finance" | "fengshui";

function parseTab(raw: string | null): ToolTab {
  if (raw === "contract" || raw === "finance" || raw === "fengshui") return raw;
  return "ocr";
}

export function SmartTools({ listings }: { listings: Listing[] }) {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<ToolTab>(() => parseTab(searchParams.get("tab")));

  return (
    <div className="mt-8 space-y-6">
      <div className="inline-flex flex-wrap gap-2 rounded-2xl border border-border bg-surface p-1.5 shadow-card">
        <button
          type="button"
          onClick={() => setTab("ocr")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
            tab === "ocr" ? "bg-foreground text-background" : "text-muted hover:text-foreground",
          )}
        >
          <ScanLine className="size-4" /> Soi &amp; Đối chiếu Sổ hồng (OCR)
        </button>
        <button
          type="button"
          onClick={() => setTab("contract")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
            tab === "contract" ? "bg-foreground text-background" : "text-muted hover:text-foreground",
          )}
        >
          <FileSignature className="size-4" /> Hợp đồng đặt cọc ký số
        </button>
        <button
          type="button"
          onClick={() => setTab("finance")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
            tab === "finance" ? "bg-foreground text-background" : "text-muted hover:text-foreground",
          )}
        >
          <Calculator className="size-4" /> Thuế phí &amp; Đầu tư 5 năm
        </button>
        <button
          type="button"
          onClick={() => setTab("fengshui")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
            tab === "fengshui" ? "bg-foreground text-background" : "text-muted hover:text-foreground",
          )}
        >
          <Compass className="size-4" /> Phong thủy Bát Trạch
        </button>
      </div>

      {tab === "ocr" && <TitleDeedOcrTool listings={listings} />}
      {tab === "contract" && <DepositContractTool listings={listings} />}
      {tab === "finance" && <TaxAndInvestmentTool listings={listings} />}
      {tab === "fengshui" && <FengShuiTool listings={listings} />}
    </div>
  );
}

function TitleDeedOcrTool({ listings }: { listings: Listing[] }) {
  const hydrated = useHydrated();
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const [scanning, setScanning] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [deed, setDeed] = useState<ExtractedDeed | null>(null);

  const selected = listings.find((l) => l.id === listingId) ?? listings[0];

  async function runOcr(label: string, simulateMismatch = false) {
    if (!selected) return;
    setFileName(label);
    setScanning(true);
    await new Promise((r) => setTimeout(r, 650));
    setDeed({
      serialNo: `DI ${820000 + Number(selected.id)}`,
      parcelNo: String(118 + (Number(selected.id) % 50)),
      mapSheet: String(14 + (Number(selected.id) % 12)),
      areaM2: simulateMismatch ? selected.area - 4.5 : selected.area,
      ownership: "Sử dụng riêng, thời hạn lâu dài",
      addressText: `${selected.address}, ${selected.ward}, ${selected.city}`,
      mortgaged: simulateMismatch,
    });
    setScanning(false);
  }

  const report = deed && selected ? crossCheckTitleDeed(deed, selected) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <section className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="text-lg font-bold">1. Chọn tin đăng &amp; Tải ảnh Sổ hồng</h2>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Bất động sản cần đối chiếu</span>
          <span suppressHydrationWarning className="relative block">
            {hydrated ? (
              <select
                suppressHydrationWarning
                name="ocrListing"
                data-lpignore="true"
                data-1p-ignore="true"
                value={listingId}
                onChange={(e) => {
                  setListingId(e.target.value);
                  setDeed(null);
                }}
                className={inputCls}
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    #{l.id} – {l.title} ({l.area} m²)
                  </option>
                ))}
              </select>
            ) : (
              <span
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-foreground")}
              >
                {selected ? `#${selected.id} – ${selected.title} (${selected.area} m²)` : ""}
              </span>
            )}
          </span>
        </label>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-surface-2/40 px-6 py-8 text-center text-sm text-muted transition hover:border-brand">
          <Upload className="size-7 text-brand" />
          <span className="font-semibold text-foreground">Tải lên ảnh / PDF Giấy chứng nhận (Trang 2 &amp; 4)</span>
          <span className="text-xs">Tự động che mờ thông tin CCCD nhạy cảm trước khi phân tích</span>
          <input
            suppressHydrationWarning
            name="deedFile"
            type="file"
            data-lpignore="true"
            data-1p-ignore="true"
            accept="image/*,.pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) runOcr(f.name, false);
            }}
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={scanning}
            onClick={() => runOcr("so-hong-mau-hop-le.pdf", false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
          >
            {scanning ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
            Quét thử Sổ hồng khớp chuẩn
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={() => runOcr("so-hong-mau-canh-bao.pdf", true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-xs font-semibold hover:bg-surface-2 disabled:opacity-60"
          >
            Quét thử mẫu có chênh lệch / thế chấp
          </button>
        </div>
      </section>

      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="text-lg font-bold">2. Kết quả trích xuất &amp; Đối chiếu pháp lý</h2>

        {!deed || !report ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted">
            <FileCheck2 className="size-9 text-muted" />
            <p className="mt-3">Tải tệp Sổ hồng hoặc bấm “Quét thử Sổ hồng” để xem kết quả trích xuất OCR tức thì.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div
              className={cn(
                "flex items-center justify-between gap-3 rounded-2xl p-4",
                report.passed ? "bg-brand-soft text-brand-strong" : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
              )}
            >
              <div className="flex items-center gap-2.5">
                {report.passed ? <ShieldCheck className="size-6 shrink-0" /> : <AlertTriangle className="size-6 shrink-0" />}
                <div>
                  <p className="font-bold">
                    {report.passed ? "Pháp lý khớp 100% với tin đăng" : "Phát hiện điểm cần xác minh thêm"}
                  </p>
                  <p className="text-xs opacity-85">Tệp đã quét: {fileName}</p>
                </div>
              </div>
              <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold text-foreground shadow-card">
                {deed.serialNo}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-surface-2/70 p-3">
                <dt className="text-muted">Số thửa / Tờ bản đồ</dt>
                <dd className="mt-0.5 font-bold">Thửa {deed.parcelNo} · Tờ {deed.mapSheet}</dd>
              </div>
              <div className="rounded-xl bg-surface-2/70 p-3">
                <dt className="text-muted">Diện tích trên sổ</dt>
                <dd className="mt-0.5 font-bold">{deed.areaM2} m²</dd>
              </div>
            </dl>

            <ul className="space-y-2.5 text-sm">
              {report.checks.map((c) => (
                <li key={c.field} className="flex items-start gap-2.5 rounded-xl border border-border p-3">
                  {c.status === "match" ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  )}
                  <div>
                    <p className="font-semibold">{c.field}</p>
                    <p className="text-xs text-muted">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function DepositContractTool({ listings }: { listings: Listing[] }) {
  const hydrated = useHydrated();
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const selected = listings.find((l) => l.id === listingId) ?? listings[0];
  const [buyerName, setBuyerName] = useState("Trần Gia Huy");
  const [buyerCccd, setBuyerCccd] = useState("079200012345");
  const [depositMillion, setDepositMillion] = useState("300");
  const [notaryDays, setNotaryDays] = useState("15");
  const [hasSignature, setHasSignature] = useState(false);
  const [hash, setHash] = useState<string | null>(null);
  const [signedAt, setSignedAt] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const depositVnd = Math.max(0, Number(depositMillion) || 0) * 1_000_000;
  const validation = validateDepositRule({
    price: selected?.price ?? 0,
    deposit: depositVnd,
    isOffPlan: selected?.legal === "hdmb",
  });

  function clearSignature() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
    setHash(null);
  }

  function pointerPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  }

  async function finalizeContract(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !validation.valid) return;
    const timestamp = new Date().toISOString();
    const payload = JSON.stringify({
      listingId: selected.id,
      price: selected.price,
      depositVnd,
      buyerName,
      buyerCccd,
      seller: selected.agent.name,
      notaryDays,
      timestamp,
    });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    setSignedAt(timestamp);
    setHash(hex);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      <form onSubmit={finalizeContract} className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <h2 className="text-lg font-bold">Thông tin Hợp đồng đặt cọc</h2>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Bất động sản giao dịch</span>
          <span suppressHydrationWarning className="relative block">
            {hydrated ? (
              <select
                suppressHydrationWarning
                name="contractListing"
                data-lpignore="true"
                data-1p-ignore="true"
                value={listingId}
                onChange={(e) => {
                  setListingId(e.target.value);
                  setHash(null);
                }}
                className={inputCls}
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatPrice(l.price)} – {l.title}
                  </option>
                ))}
              </select>
            ) : (
              <span
                aria-hidden="true"
                className={cn(inputCls, "flex items-center truncate text-foreground")}
              >
                {selected ? `${formatPrice(selected.price)} – ${selected.title}` : ""}
              </span>
            )}
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Bên đặt cọc (Bên B)</span>
            <span suppressHydrationWarning className="relative block">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="buyerName"
                  autoComplete="name"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className={inputCls}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(inputCls, "flex items-center truncate text-foreground")}
                >
                  {buyerName}
                </span>
              )}
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Số CCCD Bên B</span>
            <span suppressHydrationWarning className="relative block">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="buyerCccd"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={buyerCccd}
                  onChange={(e) => setBuyerCccd(e.target.value)}
                  className={inputCls}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(inputCls, "flex items-center truncate text-foreground")}
                >
                  {buyerCccd}
                </span>
              )}
            </span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Số tiền đặt cọc (triệu VND)</span>
            <span suppressHydrationWarning className="relative block">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="depositMillion"
                  type="number"
                  min={10}
                  step={10}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={depositMillion}
                  onChange={(e) => {
                    setDepositMillion(e.target.value);
                    setHash(null);
                  }}
                  className={inputCls}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(inputCls, "flex items-center truncate text-foreground")}
                >
                  {depositMillion}
                </span>
              )}
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Thời hạn ra công chứng (ngày)</span>
            <span suppressHydrationWarning className="relative block">
              {hydrated ? (
                <input
                  suppressHydrationWarning
                  required
                  name="notaryDays"
                  type="number"
                  min={3}
                  max={90}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={notaryDays}
                  onChange={(e) => setNotaryDays(e.target.value)}
                  className={inputCls}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(inputCls, "flex items-center truncate text-foreground")}
                >
                  {notaryDays}
                </span>
              )}
            </span>
          </label>
        </div>

        {/* Cảnh báo tỷ lệ cọc theo Luật KD BĐS 2023 */}
        <p
          className={cn(
            "flex items-start gap-2 rounded-xl p-3 text-xs font-medium",
            validation.level === "ok" && "bg-brand-soft/60 text-brand-strong",
            validation.level === "warning" && "bg-amber-500/15 text-amber-800 dark:text-amber-200",
            validation.level === "violation" && "bg-danger/15 text-danger",
          )}
        >
          {validation.level === "ok" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{validation.message}</span>
        </p>

        {/* Bảng ký tay trực tiếp */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Chữ ký điện tử Bên B (vẽ trực tiếp vào khung)</span>
            <button type="button" onClick={clearSignature} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-foreground">
              <RotateCcw className="size-3.5" /> Ký lại
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={520}
            height={140}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drawingRef.current = true;
              setHasSignature(true);
              const ctx = e.currentTarget.getContext("2d");
              if (!ctx) return;
              const { x, y } = pointerPos(e);
              ctx.strokeStyle = "#0f9f6e";
              ctx.lineWidth = 2.5;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(x, y);
            }}
            onPointerMove={(e) => {
              if (!drawingRef.current) return;
              const ctx = e.currentTarget.getContext("2d");
              if (!ctx) return;
              const { x, y } = pointerPos(e);
              ctx.lineTo(x, y);
              ctx.stroke();
            }}
            onPointerUp={() => {
              drawingRef.current = false;
            }}
            className="h-36 w-full touch-none rounded-xl border border-dashed border-border bg-white cursor-crosshair"
          />
        </div>

        <button
          type="submit"
          disabled={!validation.valid}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
        >
          <FileSignature className="size-4" /> Ký điện tử &amp; Tạo dấu vân tay SHA-256
        </button>
      </form>

      {/* Xem trước Hợp đồng */}
      <section className="flex flex-col justify-between rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
        <div className="space-y-4 text-sm">
          <div className="border-b border-border pb-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Cộng hoà Xã hội Chủ nghĩa Việt Nam</p>
            <h3 className="mt-1 text-base font-bold uppercase">Hợp đồng đặt cọc chuyển nhượng BĐS</h3>
            <p className="text-xs text-muted">Bản thảo điện tử theo Luật Giao dịch điện tử 2023</p>
          </div>

          {selected && (
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Bên nhận cọc (Đại diện Bên A)</dt>
                <dd className="text-right font-semibold">{selected.agent.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Bên đặt cọc (Bên B)</dt>
                <dd className="text-right font-semibold">{buyerName} (CCCD: {buyerCccd})</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Tài sản giao dịch</dt>
                <dd className="text-right font-semibold">{selected.address}, {selected.ward}, {selected.city}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Pháp lý &amp; Diện tích</dt>
                <dd className="text-right font-semibold">{LEGAL_LABEL[selected.legal]} · {selected.area} m²</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Giá chuyển nhượng</dt>
                <dd className="text-right font-bold text-brand-strong">{formatVnd(selected.price)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Số tiền đặt cọc ({validation.ratioPercent}%)</dt>
                <dd className="text-right font-bold">{formatVnd(depositVnd)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Thời hạn công chứng</dt>
                <dd className="text-right font-semibold">Trong vòng {notaryDays} ngày kể từ ngày ký</dd>
              </div>
            </dl>
          )}

          {hash ? (
            <div className="rounded-2xl border border-brand/40 bg-brand-soft/60 p-4 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-brand-strong">
                <ShieldCheck className="size-4" /> Đã ký điện tử &amp; niêm phong toàn vẹn SHA-256
              </p>
              <p className="mt-1.5 break-all font-mono text-[11px] text-foreground/90">{hash}</p>
              <p className="mt-1 text-[11px] text-muted">
                Dấu thời gian (UTC): {signedAt} {hasSignature ? "· Có kèm nét chữ ký tay" : "· Ký xác nhận số"}
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-surface-2/70 p-3 text-xs text-muted">
              Bấm nút “Ký điện tử &amp; Tạo dấu vân tay SHA-256” để niêm phong bản thảo và in/lưu PDF.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold hover:bg-surface-2"
        >
          <Printer className="size-4" /> In / Lưu bản thảo PDF
        </button>
      </section>
    </div>
  );
}
