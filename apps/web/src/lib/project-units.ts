import {
  computeUnitTypePricing,
  resolveProjectArchitecture,
  type ProjectArchitectureInput,
  type ProjectTowerSpec,
  type TowerUnitTypeSpec,
  type UnitTypeCode,
} from "./data/project-architecture";
import type { Project } from "./types";

export type { UnitTypeCode };
export type UnitStatus = "available" | "reserved" | "sold";
export type PaymentPlanId = "standard" | "loan0" | "fast6";

export interface ProjectUnit {
  code: string;
  tower: string;
  floor: number;
  slot: number;
  bedrooms: number;
  areaM2: number;
  direction: string;
  view: string;
  priceVnd: number;
  status: UnitStatus;
  /** Nhãn loại căn đồng bộ với Sa bàn 3D (VD: "1PN", "2PN Góc", "3PN Panorama", "Sky Penthouse") */
  unitTypeLabel?: string;
  /** Mã loại căn chuẩn hóa cho bộ lọc & đồng bộ Sa bàn 3D */
  unitTypeCode?: UnitTypeCode;
}

export interface ProjectUnitsInput
  extends Pick<Project, "slug" | "priceFromPerM2" | "status">,
    Partial<
      Pick<
        Project,
        "name" | "lat" | "lng" | "bearingDeg" | "lotWidthM" | "lotDepthM" | "customTowers" | "citySlug"
      >
    > {}

export interface GeneratedProjectInventory {
  towers: string[];
  floors: number[];
  floorsByTower: Record<string, number[]>;
  units: ProjectUnit[];
}

export interface PaymentPlanQuote {
  id: PaymentPlanId;
  name: string;
  badge: string;
  discountPercent: number;
  finalPriceVnd: number;
  bookingDepositVnd: number;
  signContractVnd: number;
  summary: string;
}

export interface ConstructionMilestone {
  phase: string;
  date: string;
  done: boolean;
  current?: boolean;
}

const DIRECTIONS = ["Đông Nam", "Đông", "Nam", "Tây Bắc", "Đông Bắc", "Tây Nam"] as const;
const FALLBACK_VIEWS = [
  "View sông / công viên",
  "View trung tâm thành phố",
  "View hồ bơi nội khu",
  "View đại lộ thoáng",
] as const;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function cleanUnitTypeName(spec: TowerUnitTypeSpec, isCorner2Pn: boolean): string {
  const beforeDot = spec.shortLabel.split("·")[0]?.trim();
  if (spec.code === "penthouse") return "Sky Penthouse";
  if (spec.code === "2pn" && !isCorner2Pn) return "2PN";
  if (beforeDot) return beforeDot;
  return `${spec.bedrooms}PN`;
}

/**
 * Chọn tối đa 6 tầng đại diện nằm gọn trong [1..tower.floors]:
 * - Luôn có tầng đỉnh `tower.floors` (chứa Sky Penthouse + 3PN Panorama)
 * - 5 tầng căn hộ điển hình trải đều từ tầng thấp đến tầng cao trên khối đế
 */
function selectTowerFloors(tower: ProjectTowerSpec): number[] {
  const maxFloor = Math.max(3, Math.round(tower.floors));
  const targetCount = Math.min(6, maxFloor);
  const floorSet = new Set<number>([maxFloor]);

  const resMin = Math.min(maxFloor - 1, Math.max(1, tower.podiumFloors + 1));
  const typicalMax = Math.max(resMin, maxFloor - 1);
  const typicalCount = targetCount - 1;

  if (typicalCount > 0) {
    const highTypical = maxFloor >= 18 ? Math.max(resMin + typicalCount - 1, maxFloor - 3) : typicalMax;
    const clampedHigh = Math.min(typicalMax, highTypical);
    const preferredLow = Math.max(resMin, Math.round(maxFloor * 0.25));
    const lowTypical = Math.min(Math.max(resMin, clampedHigh - (typicalCount - 1)), preferredLow);

    if (typicalCount === 1) {
      floorSet.add(clampedHigh);
    } else {
      for (let i = 0; i < typicalCount; i++) {
        const ratio = i / (typicalCount - 1);
        const f = Math.round(clampedHigh - ratio * (clampedHigh - lowTypical));
        floorSet.add(Math.max(1, Math.min(maxFloor - 1, f)));
      }
    }
  }

  for (let f = maxFloor - 1; floorSet.size < targetCount && f >= 1; f--) {
    floorSet.add(f);
  }

  return Array.from(floorSet).sort((a, b) => b - a);
}

function getUnitSpecByCode(
  tower: ProjectTowerSpec,
  code: UnitTypeCode,
): TowerUnitTypeSpec {
  const found = tower.unitTypes.find((u) => u.code === code);
  if (found) return found;

  const fallbackDefaults: Record<UnitTypeCode, TowerUnitTypeSpec> = {
    "1pn": {
      id: `${tower.id}-1pn`,
      code: "1pn",
      label: "Căn 1PN · 56m²",
      shortLabel: "1PN · 56m²",
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 56,
      priceFactor: 1.0,
      floorMin: Math.min(tower.floors, tower.podiumFloors + 1),
      floorMax: Math.max(1, tower.floors - 1),
      quadrant: "SW",
      color: "#38BDF8",
      viewNote: tower.viewSummary,
    },
    "2pn": {
      id: `${tower.id}-2pn`,
      code: "2pn",
      label: "Căn 2PN Góc · 92m²",
      shortLabel: "2PN Góc · 92m²",
      bedrooms: 2,
      bathrooms: 2,
      areaM2: 92,
      priceFactor: 1.04,
      floorMin: Math.min(tower.floors, tower.podiumFloors + 1),
      floorMax: Math.max(1, tower.floors - 1),
      quadrant: "NE",
      color: "#34D399",
      viewNote: tower.viewSummary,
    },
    "3pn": {
      id: `${tower.id}-3pn`,
      code: "3pn",
      label: "Căn 3PN Panorama · 128m²",
      shortLabel: "3PN Panorama · 128m²",
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 128,
      priceFactor: 1.1,
      floorMin: Math.min(tower.floors, tower.podiumFloors + 1),
      floorMax: Math.max(1, tower.floors - 1),
      quadrant: "NW",
      color: "#F59E0B",
      viewNote: tower.viewSummary,
    },
    penthouse: {
      id: `${tower.id}-penthouse`,
      code: "penthouse",
      label: "Sky Penthouse · 260m²",
      shortLabel: "Sky Penthouse · 260m²",
      bedrooms: 4,
      bathrooms: 3,
      areaM2: 260,
      priceFactor: 1.38,
      floorMin: tower.floors,
      floorMax: tower.floors,
      quadrant: "FULL",
      color: "#D4B06A",
      viewNote: tower.viewSummary,
    },
  };
  return fallbackDefaults[code];
}

function resolveUnitView(
  tower: ProjectTowerSpec,
  unitSpec: TowerUnitTypeSpec,
  slot: number,
  towerIdx: number,
  isTopFloor: boolean,
): string {
  if (unitSpec.code === "penthouse") {
    return `Panorama 360° · ${tower.viewSummary}`;
  }
  if (isTopFloor || slot === 1 || slot === 6) {
    return tower.viewSummary;
  }
  if (slot === 2) {
    return unitSpec.viewNote.split("·")[0]?.trim() || tower.viewSummary;
  }
  return FALLBACK_VIEWS[(slot + towerIdx) % FALLBACK_VIEWS.length];
}

/**
 * Sinh bảng hàng tòa tháp xác định (deterministic) đồng bộ 1:1 với Single Source of Truth
 * `resolveProjectArchitecture()` — đúng toàn bộ tòa tháp, số tầng thực tế & cả 4 loại căn
 * (1PN, 2PN, 3PN Panorama, Sky Penthouse trên tầng đỉnh).
 */
export function generateProjectUnits(project: ProjectUnitsInput): GeneratedProjectInventory {
  const archInput: ProjectArchitectureInput = {
    slug: project.slug,
    name: project.name,
    lat: project.lat,
    lng: project.lng,
    bearingDeg: project.bearingDeg,
    lotWidthM: project.lotWidthM,
    lotDepthM: project.lotDepthM,
    customTowers: project.customTowers,
    priceFromPerM2: project.priceFromPerM2,
    citySlug: project.citySlug,
  };

  const arch = resolveProjectArchitecture(archInput);
  const towers = arch.towers.map((t) => t.name);
  const floorsByTower: Record<string, number[]> = {};
  const baseSeed = hashSeed(project.slug);
  const units: ProjectUnit[] = [];

  const soldThreshold =
    project.status === "da-ban-giao" ? 64 : project.status === "dang-ban-giao" ? 52 : 38;
  const reservedThreshold = soldThreshold + 16;

  for (let t = 0; t < arch.towers.length; t++) {
    const towerSpec = arch.towers[t];
    const towerFloors = selectTowerFloors(towerSpec);
    floorsByTower[towerSpec.name] = towerFloors;

    const spec1pn = getUnitSpecByCode(towerSpec, "1pn");
    const spec2pn = getUnitSpecByCode(towerSpec, "2pn");
    const spec3pn = getUnitSpecByCode(towerSpec, "3pn");
    const specPh = getUnitSpecByCode(towerSpec, "penthouse");

    const towerStartIdx = units.length;

    for (const floor of towerFloors) {
      const isTopFloor = floor === towerSpec.floors;

      for (let slot = 1; slot <= 6; slot++) {
        const seed = (baseSeed + t * 997 + floor * 37 + slot * 13) % 100;

        let unitSpec: TowerUnitTypeSpec;
        let isCorner2Pn = false;

        if (isTopFloor) {
          // Tầng đỉnh: 2 căn góc Sky Penthouse (slot 1 & 6) + 4 căn 3PN Panorama (slot 2..5)
          unitSpec = slot === 1 || slot === 6 ? specPh : spec3pn;
        } else {
          // Tầng căn hộ điển hình: đủ 1PN (slot 3), 2PN Góc (slot 2), 2PN (slot 4, 5), 3PN Panorama (slot 1, 6)
          if (slot === 1 || slot === 6) {
            unitSpec = spec3pn;
          } else if (slot === 3) {
            unitSpec = spec1pn;
          } else {
            unitSpec = spec2pn;
            isCorner2Pn = slot === 2;
          }
        }

        const areaM2 =
          unitSpec.code === "2pn" && !isCorner2Pn
            ? Math.max(68, unitSpec.areaM2 - 6)
            : unitSpec.areaM2;

        const basePricing = computeUnitTypePricing(
          project.priceFromPerM2,
          unitSpec,
          floor,
          towerSpec.floors,
        );
        const areaRatio = unitSpec.areaM2 > 0 ? areaM2 / unitSpec.areaM2 : 1;
        const cornerPremium = !isTopFloor && (slot === 1 || slot === 6) ? 1.03 : 1;
        const priceVnd =
          Math.round((basePricing.totalPriceVnd * areaRatio * cornerPremium) / 10_000_000) *
          10_000_000;

        const status: UnitStatus =
          seed < soldThreshold ? "sold" : seed < reservedThreshold ? "reserved" : "available";

        units.push({
          code: `${towerSpec.code}-${floor}.0${slot}`,
          tower: towerSpec.name,
          floor,
          slot,
          bedrooms: unitSpec.bedrooms,
          areaM2,
          direction: DIRECTIONS[(slot + floor + t) % DIRECTIONS.length],
          view: resolveUnitView(towerSpec, unitSpec, slot, t, isTopFloor),
          priceVnd,
          status,
          unitTypeLabel: cleanUnitTypeName(unitSpec, isCorner2Pn),
          unitTypeCode: unitSpec.code,
        });
      }
    }

    // Bảo đảm mỗi loại căn (1PN, 2PN, 3PN, Sky Penthouse) trong mỗi tòa luôn có ít nhất 1 căn đang mở bán
    const towerSlice = units.slice(towerStartIdx);
    for (const typeCode of ["1pn", "2pn", "3pn", "penthouse"] as const) {
      const ofType = towerSlice.filter((u) => u.unitTypeCode === typeCode);
      if (ofType.length > 0 && !ofType.some((u) => u.status === "available")) {
        const candidate = ofType.find((u) => u.status === "reserved") ?? ofType[0];
        candidate.status = "available";
      }
    }
  }

  const floors = towers[0] ? floorsByTower[towers[0]] ?? [] : [];

  return { towers, floors, floorsByTower, units };
}

export function getPaymentPlans(priceVnd: number): PaymentPlanQuote[] {
  const fast6Price = Math.round((priceVnd * 0.94) / 1_000_000) * 1_000_000;
  return [
    {
      id: "standard",
      name: "Thanh toán chuẩn (12 đợt)",
      badge: "Phổ biến",
      discountPercent: 0,
      finalPriceVnd: priceVnd,
      bookingDepositVnd: 100_000_000,
      signContractVnd: Math.round(priceVnd * 0.15),
      summary: "Ký HĐMB đóng 15%, mỗi 2 tháng đóng 5% theo tiến độ đến khi nhận bàn giao nhà.",
    },
    {
      id: "loan0",
      name: "Vay 70% · Hỗ trợ lãi suất 0%",
      badge: "Ân hạn 24 tháng",
      discountPercent: 0,
      finalPriceVnd: priceVnd,
      bookingDepositVnd: 100_000_000,
      signContractVnd: Math.round(priceVnd * 0.2),
      summary: "Vốn tự có 30%, ngân hàng liên kết giải ngân 70% miễn lãi & ân hạn gốc 24 tháng.",
    },
    {
      id: "fast6",
      name: "Thanh toán nhanh (95%)",
      badge: "Chiết khấu 6%",
      discountPercent: 6,
      finalPriceVnd: fast6Price,
      bookingDepositVnd: 100_000_000,
      signContractVnd: Math.round(fast6Price * 0.95),
      summary: `Tiết kiệm ngay ${Math.round((priceVnd - fast6Price) / 1_000_000).toLocaleString("vi-VN")} triệu khi thanh toán sớm 95% giá trị HĐMB.`,
    },
  ];
}

export function getProjectMilestones(status: Project["status"], handover: string): ConstructionMilestone[] {
  const delivered = status === "da-ban-giao";
  const handingOver = status === "dang-ban-giao";
  return [
    { phase: "Hoàn thiện pháp lý 1/500 & Giấy phép xây dựng", date: "Hoàn tất", done: true },
    { phase: "Xong phần móng & Đủ điều kiện mở bán (Sở Xây dựng)", date: "Hoàn tất", done: true },
    {
      phase: "Cất nóc phần thô & Hoàn thiện mặt ngoài kính Low-E",
      date: delivered || handingOver ? "Hoàn tất" : "Đang triển khai",
      done: delivered || handingOver,
      current: !delivered && !handingOver,
    },
    {
      phase: "Nghiệm thu PCCC & Bàn giao căn hộ",
      date: handover,
      done: delivered,
      current: handingOver,
    },
    {
      phase: "Cấp Giấy chứng nhận (Sổ hồng lâu dài)",
      date: delivered ? "Đang bàn giao sổ" : "Sau nhận nhà 6–12 tháng",
      done: delivered,
    },
  ];
}
