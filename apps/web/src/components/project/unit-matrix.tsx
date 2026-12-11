"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Compass,
  Crown,
  Eye,
  KeyRound,
  Layers,
  Loader2,
  Maximize2,
  Sparkles,
} from "lucide-react";
import { submitViewingLead } from "@/lib/actions";
import { formatPrice, formatVnd } from "@/lib/format";
import {
  getPaymentPlans,
  type PaymentPlanId,
  type ProjectUnit,
  type UnitStatus,
  type UnitTypeCode,
} from "@/lib/project-units";
import { cn } from "@/lib/utils";

export interface SelectUnitFloorEventDetail {
  towerName?: string;
  towerCode?: string;
  floor?: number;
  bedrooms?: number;
  unitType?: UnitTypeCode | string;
}

export interface ProjectUnitMatrixProps {
  projectName: string;
  projectSlug: string;
  towers: string[];
  floors: number[];
  floorsByTower?: Record<string, number[]>;
  units: ProjectUnit[];
  /** Neo ID của section; truyền "" nếu phần tử bọc ngoài đã giữ id="bang-hang-du-an" */
  sectionId?: string;
}

function getNextDayIsoDate(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(tomorrow);
  } catch {
    return tomorrow.toISOString().slice(0, 10);
  }
}

function getUnitTypeCode(unit: ProjectUnit): UnitTypeCode {
  if (unit.unitTypeCode) return unit.unitTypeCode;
  if (unit.unitTypeLabel?.toLowerCase().includes("penthouse") || unit.bedrooms >= 4) {
    return "penthouse";
  }
  if (unit.bedrooms === 1) return "1pn";
  if (unit.bedrooms === 2) return "2pn";
  return "3pn";
}

function normalizeUnitTypeFromEvent(detail: SelectUnitFloorEventDetail): UnitTypeCode | null {
  const raw = (detail.unitType ?? "").trim().toLowerCase();
  if (raw === "penthouse" || raw === "sky-penthouse" || raw.includes("penthouse")) return "penthouse";
  if (raw === "1pn" || raw === "1br") return "1pn";
  if (raw === "2pn" || raw === "2br") return "2pn";
  if (raw === "3pn" || raw === "3br") return "3pn";

  if (typeof detail.bedrooms === "number" && Number.isFinite(detail.bedrooms)) {
    if (detail.bedrooms >= 4) return "penthouse";
    if (detail.bedrooms === 1) return "1pn";
    if (detail.bedrooms === 2) return "2pn";
    if (detail.bedrooms === 3) return "3pn";
  }
  return null;
}

function pickBestUnit(list: ProjectUnit[]): ProjectUnit | undefined {
  return (
    list.find((u) => u.status === "available") ??
    list.find((u) => u.status === "reserved") ??
    list[0]
  );
}

const STATUS_META: Record<UnitStatus, { label: string; dot: string; cell: string }> = {
  available: {
    label: "Đang mở bán",
    dot: "bg-brand",
    cell: "border-brand/40 bg-brand-soft/60 text-brand-strong hover:border-brand hover:bg-brand-soft",
  },
  reserved: {
    label: "Đã giữ chỗ",
    dot: "bg-amber-500",
    cell: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:border-amber-500",
  },
  sold: {
    label: "Đã bán",
    dot: "bg-muted/50",
    cell: "border-dashed border-border bg-surface-2/80 text-muted hover:bg-surface-2 hover:text-foreground",
  },
};

const UNIT_TYPE_META: Record<UnitTypeCode, { label: string; short: string }> = {
  "1pn": { label: "1PN", short: "1PN" },
  "2pn": { label: "2PN", short: "2PN" },
  "3pn": { label: "3PN", short: "3PN" },
  penthouse: { label: "Sky Penthouse", short: "Sky PH" },
};

const UNIT_TYPE_ORDER: readonly UnitTypeCode[] = ["1pn", "2pn", "3pn", "penthouse"];

export function ProjectUnitMatrix({
  projectName,
  projectSlug,
  towers,
  floors,
  floorsByTower,
  units,
  sectionId = "bang-hang-du-an",
}: ProjectUnitMatrixProps) {
  const [tower, setTower] = useState(towers[0] ?? "");
  const [statusFilter, setStatusFilter] = useState<UnitStatus | "all">("all");
  const [unitTypeFilter, setUnitTypeFilter] = useState<UnitTypeCode | "all">("all");
  const [syncedBanner, setSyncedBanner] = useState<string | null>(null);

  const activeTower = towers.includes(tower) ? tower : (towers[0] ?? "");

  const towerUnits = useMemo(
    () => units.filter((u) => u.tower === activeTower),
    [units, activeTower],
  );

  const activeFloors = useMemo(() => {
    const explicit = floorsByTower?.[activeTower];
    if (explicit && explicit.length > 0) return explicit;
    const derived = Array.from(new Set(towerUnits.map((u) => u.floor))).sort((a, b) => b - a);
    return derived.length > 0 ? derived : floors;
  }, [floorsByTower, activeTower, towerUnits, floors]);

  const defaultSelected = useMemo(() => pickBestUnit(towerUnits), [towerUnits]);
  const [selectedCode, setSelectedCode] = useState<string>(defaultSelected?.code ?? "");
  const [planId, setPlanId] = useState<PaymentPlanId>("standard");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingDate, setBookingDate] = useState("");
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookedScore, setBookedScore] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = towerUnits.find((u) => u.code === selectedCode) ?? defaultSelected;

  const counts = useMemo(() => {
    let available = 0;
    let reserved = 0;
    let sold = 0;
    for (const u of towerUnits) {
      if (u.status === "available") available++;
      else if (u.status === "reserved") reserved++;
      else sold++;
    }
    return { available, reserved, sold };
  }, [towerUnits]);

  const typeCounts = useMemo(() => {
    const map: Record<UnitTypeCode, number> = { "1pn": 0, "2pn": 0, "3pn": 0, penthouse: 0 };
    for (const u of towerUnits) {
      map[getUnitTypeCode(u)] += 1;
    }
    return map;
  }, [towerUnits]);

  // Đồng bộ trực tiếp từ Tower3DExplorer ("Xem bảng hàng tầng X")
  useEffect(() => {
    function handleSelectUnitFloor(event: Event) {
      const detail = (event as CustomEvent<SelectUnitFloorEventDetail | undefined>).detail;
      if (!detail) return;

      const requestedTowerName = detail.towerName?.trim();
      const requestedTowerCode = detail.towerCode?.trim().toUpperCase();

      let matchedTower = activeTower;
      if (requestedTowerName) {
        const exact = towers.find((t) => t === requestedTowerName);
        const partial = towers.find(
          (t) =>
            t.toLowerCase().includes(requestedTowerName.toLowerCase()) ||
            requestedTowerName.toLowerCase().includes(t.toLowerCase()),
        );
        matchedTower = exact ?? partial ?? matchedTower;
      } else if (requestedTowerCode) {
        const byCode = units.find((u) => u.code.toUpperCase().startsWith(`${requestedTowerCode}-`))?.tower;
        const byLabel = towers.find((t) =>
          t.toUpperCase().includes(`THÁP ${requestedTowerCode}`) ||
          t.toUpperCase().startsWith(requestedTowerCode),
        );
        matchedTower = byCode ?? byLabel ?? matchedTower;
      }

      const targetUnits = units.filter((u) => u.tower === matchedTower);
      if (targetUnits.length === 0) return;

      const requestedType = normalizeUnitTypeFromEvent(detail);
      const hasRequestedType =
        requestedType !== null && targetUnits.some((u) => getUnitTypeCode(u) === requestedType);

      const candidatePool = hasRequestedType
        ? targetUnits.filter((u) => getUnitTypeCode(u) === requestedType)
        : targetUnits;

      const targetFloor =
        typeof detail.floor === "number" && Number.isFinite(detail.floor) ? detail.floor : null;

      let chosen: ProjectUnit | undefined;
      if (targetFloor !== null) {
        const candidateFloors = Array.from(new Set(candidatePool.map((u) => u.floor)));
        candidateFloors.sort((a, b) => Math.abs(a - targetFloor) - Math.abs(b - targetFloor) || b - a);
        const closestFloor = candidateFloors[0];
        const onClosestFloor = candidatePool.filter((u) => u.floor === closestFloor);
        chosen = pickBestUnit(onClosestFloor);
      }
      if (!chosen) {
        chosen = pickBestUnit(candidatePool) ?? pickBestUnit(targetUnits);
      }

      setTower(matchedTower);
      setStatusFilter("all");
      setUnitTypeFilter(hasRequestedType && requestedType ? requestedType : "all");
      if (chosen) {
        setSelectedCode(chosen.code);
      }
      setBookedScore(null);
      setBookingError(null);
      setSyncedBanner(
        chosen
          ? `Đồng bộ 3D: ${matchedTower} · Tầng ${chosen.floor}${
              requestedType ? ` · ${UNIT_TYPE_META[requestedType].label}` : ""
            }`
          : null,
      );
    }

    window.addEventListener("ancu:select-unit-floor", handleSelectUnitFloor);
    return () => window.removeEventListener("ancu:select-unit-floor", handleSelectUnitFloor);
  }, [activeTower, towers, units]);

  const plans = useMemo(() => (selected ? getPaymentPlans(selected.priceVnd) : []), [selected]);
  const activePlan = plans.find((p) => p.id === planId) ?? plans[0];

  function handleTowerSwitch(nextTower: string) {
    setTower(nextTower);
    setBookedScore(null);
    setBookingError(null);
    setSyncedBanner(null);

    const nextUnits = units.filter((u) => u.tower === nextTower);
    const filtered = nextUnits.filter(
      (u) =>
        (statusFilter === "all" || u.status === statusFilter) &&
        (unitTypeFilter === "all" || getUnitTypeCode(u) === unitTypeFilter),
    );
    const nextPick = pickBestUnit(filtered) ?? pickBestUnit(nextUnits);
    if (nextPick) setSelectedCode(nextPick.code);
  }

  function handleUnitTypeFilterChange(nextType: UnitTypeCode | "all") {
    const resolved: UnitTypeCode | "all" = unitTypeFilter === nextType ? "all" : nextType;
    setUnitTypeFilter(resolved);
    setSyncedBanner(null);

    if (resolved !== "all" && selected && getUnitTypeCode(selected) !== resolved) {
      const matching = towerUnits.filter(
        (u) =>
          getUnitTypeCode(u) === resolved &&
          (statusFilter === "all" || u.status === statusFilter),
      );
      const nextPick =
        pickBestUnit(matching) ?? pickBestUnit(towerUnits.filter((u) => getUnitTypeCode(u) === resolved));
      if (nextPick) {
        setSelectedCode(nextPick.code);
        setBookedScore(null);
        setBookingError(null);
      }
    }
  }

  function handleStatusFilterChange(nextStatus: UnitStatus | "all") {
    const resolved: UnitStatus | "all" = statusFilter === nextStatus ? "all" : nextStatus;
    setStatusFilter(resolved);
    setSyncedBanner(null);

    if (resolved !== "all" && selected && selected.status !== resolved) {
      const matching = towerUnits.filter(
        (u) =>
          u.status === resolved &&
          (unitTypeFilter === "all" || getUnitTypeCode(u) === unitTypeFilter),
      );
      const nextPick =
        matching[0] ?? towerUnits.find((u) => u.status === resolved);
      if (nextPick) {
        setSelectedCode(nextPick.code);
        setBookedScore(null);
        setBookingError(null);
      }
    }
  }

  function handleBookingSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setBookingError(null);
    const fd = new FormData(e.currentTarget);
    const resolvedDate = String(fd.get("date") ?? "").trim() || bookingDate || getNextDayIsoDate();
    fd.set("date", resolvedDate);
    fd.set(
      "listing",
      `${projectName} – Căn ${selected.code} (${selected.unitTypeLabel ?? `${selected.bedrooms}PN`}, ${selected.areaM2}m², ${activePlan?.name ?? ""})`,
    );
    fd.set("listingSlug", `du-an-${projectSlug}`);
    startTransition(async () => {
      try {
        const res = await submitViewingLead(fd);
        if (res.ok) {
          setBookedScore(res.aiScore);
          setBookingOpen(false);
          setBookingError(null);
        } else {
          setBookingError(
            res.error ??
              "Không thể ghi nhận đăng ký giữ chỗ lúc này. Vui lòng kiểm tra thông tin và thử lại.",
          );
        }
      } catch {
        setBookingError("Kết nối tạm gián đoạn. Vui lòng thử lại sau giây lát.");
      }
    });
  }

  const selectedTypeCode = selected ? getUnitTypeCode(selected) : "2pn";
  const selectedHeadingType =
    selectedTypeCode === "penthouse"
      ? selected?.unitTypeLabel ?? "Sky Penthouse"
      : `${selected?.bedrooms ?? 2} phòng ngủ`;
  const selectedPricePerM2 =
    selected && activePlan && selected.areaM2 > 0
      ? Math.round(activePlan.finalPriceVnd / selected.areaM2 / 1_000_000) * 1_000_000
      : null;

  return (
    <section
      id={sectionId || undefined}
      className="scroll-mt-24 space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-card sm:p-6"
    >
      {/* Tiêu đề & Chọn tòa tháp */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
            <Building2 className="size-3.5 shrink-0" aria-hidden /> Bảng hàng trực quan CĐT
          </p>
          <h2 className="mt-1 text-balance text-lg font-bold tracking-tight sm:text-xl">
            Giỏ hàng theo Tòa &amp; Tầng – {projectName}
          </h2>
        </div>

        {/* Chuyển tòa tháp — hỗ trợ linh hoạt 2, 3, 4+ tháp không vỡ khung */}
        <div
          role="group"
          aria-label="Chọn tòa tháp"
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-border bg-surface-2 p-1 text-xs font-semibold sm:rounded-full"
        >
          {towers.map((t) => {
            const isActive = activeTower === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleTowerSwitch(t)}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1.5 transition",
                  isActive
                    ? "bg-surface text-foreground shadow-card"
                    : "text-muted hover:text-foreground",
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bộ lọc trạng thái & loại căn hộ */}
      <div className="flex flex-col gap-2.5 border-y border-border/70 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            aria-pressed={statusFilter === "all"}
            onClick={() => handleStatusFilterChange("all")}
            className={cn(
              "whitespace-nowrap rounded-full border px-3 py-1 font-semibold transition",
              statusFilter === "all"
                ? "border-foreground bg-foreground text-background"
                : "border-border hover:bg-surface-2",
            )}
          >
            Tất cả ({towerUnits.length})
          </button>
          {(["available", "reserved", "sold"] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => handleStatusFilterChange(st)}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-semibold transition",
                  active
                    ? "border-brand bg-brand-soft text-brand-strong"
                    : "border-border hover:bg-surface-2",
                )}
              >
                <span className={cn("size-2 shrink-0 rounded-full", STATUS_META[st].dot)} />
                {STATUS_META[st].label} ({counts[st]})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-muted">
            <Layers className="size-3.5 shrink-0" aria-hidden /> Loại căn:
          </span>
          <button
            type="button"
            aria-pressed={unitTypeFilter === "all"}
            onClick={() => setUnitTypeFilter("all")}
            className={cn(
              "whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
              unitTypeFilter === "all"
                ? "border-brand bg-brand-soft text-brand-strong"
                : "border-border text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            Mọi loại
          </button>
          {UNIT_TYPE_ORDER.filter((code) => typeCounts[code] > 0).map((code) => {
            const active = unitTypeFilter === code;
            const isPh = code === "penthouse";
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => handleUnitTypeFilterChange(code)}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                  active
                    ? "border-brand bg-brand-soft text-brand-strong"
                    : "border-border text-muted hover:bg-surface-2 hover:text-foreground",
                )}
              >
                {isPh && <Crown className="size-3 shrink-0 text-brand" aria-hidden />}
                <span>{UNIT_TYPE_META[code].label}</span>
                <span className="tabular-nums">({typeCounts[code]})</span>
              </button>
            );
          })}

          {syncedBanner && (
            <span
              role="status"
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-brand/35 bg-brand-soft/80 px-2.5 py-1 text-[11px] font-semibold text-brand-strong"
            >
              <Sparkles className="size-3 shrink-0" aria-hidden />
              {syncedBanner}
            </span>
          )}
        </div>
      </div>

      {/* Bố cục rộng rãi: Ma trận toàn chiều ngang (100% đủ 6 cột không bao giờ bị cắt) + Bảng chi tiết 2 cột phía dưới */}
      <div className="space-y-5">
        {/* Ma trận tầng × căn */}
        <div
          tabIndex={0}
          role="region"
          aria-label={`Ma trận bảng hàng ${projectName} – ${activeTower}`}
          className="min-w-0 overflow-x-auto pb-1 outline-none focus-visible:ring-2 focus-visible:ring-brand/40 md:overflow-visible md:pb-0"
        >
          <div className="min-w-[500px] space-y-2 md:min-w-0">
            {activeFloors.map((floor) => {
              const row = towerUnits
                .filter((u) => u.floor === floor)
                .sort((a, b) => a.slot - b.slot);
              if (row.length === 0) return null;
              const rowHasPenthouse = row.some((u) => getUnitTypeCode(u) === "penthouse");

              return (
                <div
                  key={floor}
                  className="grid grid-cols-[58px_repeat(6,minmax(0,1fr))] items-stretch gap-1.5 sm:grid-cols-[66px_repeat(6,minmax(0,1fr))] sm:gap-2"
                >
                  <div className="flex flex-col justify-center pr-1">
                    <span className="whitespace-nowrap text-xs font-bold tabular-nums text-foreground">
                      Tầng {floor}
                    </span>
                    {rowHasPenthouse && (
                      <span className="whitespace-nowrap text-[10px] font-semibold leading-tight text-brand-strong">
                        Đỉnh tháp
                      </span>
                    )}
                  </div>

                  {row.map((u) => {
                    const uType = getUnitTypeCode(u);
                    const isPh = uType === "penthouse";
                    const dimmed =
                      (statusFilter !== "all" && u.status !== statusFilter) ||
                      (unitTypeFilter !== "all" && uType !== unitTypeFilter);
                    const active = selected?.code === u.code;

                    return (
                      <button
                        key={u.code}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedCode(u.code);
                          setBookedScore(null);
                          setBookingError(null);
                        }}
                        className={cn(
                          "group flex min-w-0 flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition sm:px-2 sm:py-2.5",
                          STATUS_META[u.status].cell,
                          isPh && u.status === "available" && "border-brand/70",
                          active && "ring-2 ring-brand ring-offset-1 ring-offset-surface",
                          dimmed && "opacity-45",
                        )}
                      >
                        <span className="inline-flex max-w-full items-center gap-1 whitespace-nowrap text-[11px] font-bold leading-tight tabular-nums sm:text-xs">
                          {isPh && <Crown className="size-3 shrink-0" aria-hidden />}
                          <span>{u.code}</span>
                        </span>
                        <span className="mt-0.5 max-w-full truncate whitespace-nowrap text-[10px] font-medium leading-tight tabular-nums sm:text-[11px]">
                          {isPh ? (
                            <>
                              <span className="hidden xl:inline">Sky </span>PH · {u.areaM2}m²
                            </>
                          ) : (
                            `${u.bedrooms}PN · ${u.areaM2}m²`
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Khung chi tiết căn đang chọn + 3 phương án thanh toán */}
        {selected && activePlan && (
          <div className="space-y-4 rounded-2xl border border-border bg-background p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:items-start">
              {/* Cột trái: Nhận diện căn, Giá không vỡ dòng & Thông số dạng pill sạch */}
              <div className="min-w-0 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                        <span className={cn("size-2 shrink-0 rounded-full", STATUS_META[selected.status].dot)} />
                        {STATUS_META[selected.status].label}
                      </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-brand/30 bg-brand-soft/75 px-2.5 py-0.5 text-[11px] font-bold text-brand-strong">
                        {selectedTypeCode === "penthouse" && (
                          <Crown className="size-3 shrink-0" aria-hidden />
                        )}
                        {selected.unitTypeLabel ?? UNIT_TYPE_META[selectedTypeCode].label}
                      </span>
                    </div>

                    <h3 className="text-balance text-lg font-bold leading-snug tracking-tight text-foreground">
                      Căn <span className="whitespace-nowrap">{selected.code}</span> · {selectedHeadingType}
                    </h3>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="whitespace-nowrap text-xl font-bold leading-tight tabular-nums text-brand-strong sm:text-2xl">
                      {formatPrice(activePlan.finalPriceVnd)}
                    </p>
                    {activePlan.discountPercent > 0 ? (
                      <p className="mt-0.5 whitespace-nowrap text-[11px] tabular-nums text-muted line-through">
                        {formatPrice(selected.priceVnd)}
                      </p>
                    ) : (
                      selectedPricePerM2 && (
                        <p className="mt-0.5 whitespace-nowrap text-[11px] font-medium tabular-nums text-muted">
                          ~{formatPrice(selectedPricePerM2)}/m²
                        </p>
                      )
                    )}
                  </div>
                </div>

                {/* Specs dạng inline pills: không bao giờ rớt dấu chấm mồ côi khi xuống dòng */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface px-2.5 py-1 font-medium text-foreground/90">
                    <Maximize2 className="size-3.5 shrink-0 text-brand" aria-hidden />
                    <span className="whitespace-nowrap tabular-nums">{selected.areaM2} m²</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface px-2.5 py-1 font-medium text-foreground/90">
                    <Compass className="size-3.5 shrink-0 text-brand" aria-hidden />
                    <span className="whitespace-nowrap">Ban công {selected.direction}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface px-2.5 py-1 font-medium text-foreground/90">
                    <Eye className="size-3.5 shrink-0 text-brand" aria-hidden />
                    <span>{selected.view}</span>
                  </span>
                </div>

                {/* Tóm tắt phương án đang chọn */}
                <div className="rounded-xl border border-border/70 bg-surface-2/70 p-3 text-xs leading-relaxed text-muted">
                  <p>{activePlan.summary}</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-foreground">
                    <span className="whitespace-nowrap tabular-nums">
                      Booking giữ chỗ: {formatVnd(activePlan.bookingDepositVnd)}
                    </span>
                    <span className="whitespace-nowrap tabular-nums">
                      Ký HĐMB: {formatPrice(activePlan.signContractVnd)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Cột phải: 3 Phương án thanh toán */}
              <div className="min-w-0 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Chính sách thanh toán
                </p>
                <div className="grid gap-1.5">
                  {plans.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={planId === p.id}
                      onClick={() => setPlanId(p.id)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition",
                        planId === p.id
                          ? "border-brand bg-brand-soft/60 font-semibold text-foreground"
                          : "border-border bg-surface hover:bg-surface-2/60",
                      )}
                    >
                      <span className="min-w-0 leading-snug">{p.name}</span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-surface px-2.5 py-0.5 text-[10px] font-bold text-brand-strong">
                        {p.badge}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Khu vực Đăng ký giữ chỗ — rộng thoáng, không bao giờ gãy mã căn A-28.06 */}
            <div className="border-t border-border/80 pt-4">
              {bookedScore !== null ? (
                <div className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-3.5 text-xs text-brand-strong">
                  <p className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                    <span>
                      Đã ghi nhận đăng ký giữ chỗ căn{" "}
                      <span className="whitespace-nowrap">{selected.code}</span>!
                    </span>
                  </p>
                  <p className="mt-1 text-foreground">
                    Yêu cầu đã đồng bộ vào CRM AnCư (AI Lead Score: {bookedScore}/100). Chuyên viên CĐT sẽ liên hệ gửi bảng tính dòng tiền PDF.
                  </p>
                </div>
              ) : bookingOpen ? (
                <form onSubmit={handleBookingSubmit} className="space-y-3">
                  {bookingError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs font-medium text-danger"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{bookingError}</span>
                    </div>
                  )}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      suppressHydrationWarning
                      required
                      name="name"
                      autoComplete="name"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      placeholder="Họ tên của bạn"
                      className="h-10 rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                    />
                    <input
                      suppressHydrationWarning
                      required
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      placeholder="Số điện thoại"
                      className="h-10 rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                    />
                    <input
                      suppressHydrationWarning
                      required
                      type="date"
                      name="date"
                      aria-label="Ngày dự kiến tư vấn / xem căn mẫu"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                    />
                  </div>
                  <input
                    type="hidden"
                    name="note"
                    value={`Đăng ký giữ chỗ căn ${selected.code} (${activePlan.name})`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={pending}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
                    >
                      {pending ? (
                        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                      ) : (
                        <Sparkles className="size-3.5 shrink-0" aria-hidden />
                      )}
                      <span>
                        Xác nhận giữ chỗ căn{" "}
                        <span className="whitespace-nowrap">{selected.code}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingOpen(false);
                        setBookingError(null);
                      }}
                      className="h-10 rounded-full border border-border px-4 text-xs font-semibold hover:bg-surface-2"
                    >
                      Huỷ
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={selected.status === "sold"}
                  onClick={() => {
                    setBookingDate(getNextDayIsoDate());
                    setBookingError(null);
                    setBookingOpen(true);
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <KeyRound className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 leading-snug">
                    {selected.status === "sold" ? (
                      <>
                        Căn <span className="whitespace-nowrap">{selected.code}</span> đã bán — hãy chọn căn khác
                      </>
                    ) : (
                      <>
                        Đăng ký giữ chỗ &amp; nhận phiếu tính giá{" "}
                        <span className="whitespace-nowrap">{selected.code}</span>
                      </>
                    )}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
