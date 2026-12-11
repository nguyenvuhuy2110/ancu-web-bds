"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe2,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  BlueprintUploader,
  type BlueprintInferredMeta,
} from "@/components/listing/blueprint-uploader";
import { updateListingAction } from "@/lib/actions";
import { VIDEO_TOURS } from "@/lib/data/images";
import { CITIES } from "@/lib/data/locations";
import { PROJECTS } from "@/lib/data/projects";
import type { PropertyImageSet } from "@/lib/data/property-sets";
import type { ArchitecturalBlueprint } from "@/lib/floor-plan";
import { formatPrice, LEGAL_LABEL, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { checkListingCompliance, suggestListingTitle } from "@/lib/listing-compliance";
import type { StoredListing } from "@/lib/store";
import type {
  Direction,
  LegalStatus,
  Project,
  PropertyType,
  TourScene,
  TransactionType,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  buildLinkedRoomsFromTaggedPhotos,
  buildStudioTourScenes,
  defaultLotDimsForType,
  defaultRoomTagForIndex,
  formatPriceVerdictMessage,
  getRoomTagOptions,
  HydratedControl,
  inferRoomTagFromExistingLabel,
  resolveDistrictCenter,
  resolveProjectUnitSetsForPicker,
  STUDIO_AMENITIES,
  STUDIO_DIRECTIONS,
  StudioCard,
  StudioLivePreviewPanel,
  syncCustomBlueprintForOutput,
  triggerDetachedFilePicker,
  useStudioHydrated,
} from "../../post-listing-form";

const fieldCls =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-ring";
const selectFieldCls = cn(fieldCls, "truncate pr-8");

interface KeptPhotoItem {
  id: string;
  url: string;
  roomTag: string;
}

interface UploadedPhoto {
  id: string;
  name: string;
  url: string;
  pHash: string;
  isDuplicate: boolean;
  duplicateOfListingId?: string;
  roomTag: string;
}

interface CustomPanoItem {
  id: string;
  label: string;
  src: string;
}

interface UploadApiResponse {
  files?: Array<{
    url: string;
    pHash: string;
    width: number;
    height: number;
    duplicateOfListingId?: string;
  }>;
  error?: string;
}

function toEditablePrice(price: number, transaction: TransactionType): string {
  const divisor = transaction === "ban" ? 1_000_000_000 : 1_000_000;
  const val = price / divisor;
  return Number.isFinite(val) ? String(Number(val.toFixed(2))) : "";
}

export function EditListingForm({
  listing,
  projects = PROJECTS,
}: {
  listing: StoredListing;
  projects?: Project[];
}) {
  const hydrated = useStudioHydrated();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const initialCity = CITIES.find((c) => c.slug === listing.citySlug) ?? CITIES[0];
  const initialDistrict =
    initialCity.districts.find((d) => d.slug === listing.districtSlug) ?? initialCity.districts[0];
  const initialLot = defaultLotDimsForType(listing.propertyType, listing.area);

  const [transaction, setTransaction] = useState<TransactionType>(listing.transaction);
  const [type, setType] = useState<PropertyType>(listing.propertyType);
  const [projectSlug, setProjectSlug] = useState(listing.projectSlug ?? "");
  const [appliedUnitSetId, setAppliedUnitSetId] = useState<string | null>(null);

  const [city, setCity] = useState(initialCity.slug);
  const [district, setDistrict] = useState(initialDistrict.slug);
  const [ward, setWard] = useState(listing.ward);
  const [title, setTitle] = useState(listing.title);
  const [streetAddress, setStreetAddress] = useState(
    [listing.address, listing.ward].filter(Boolean).join(", "),
  );
  const [area, setArea] = useState(String(listing.area));
  const [price, setPrice] = useState(toEditablePrice(listing.price, listing.transaction));

  // Công năng Kiến trúc & Pháp lý
  const [bedrooms, setBedrooms] = useState(String(Math.min(6, Math.max(0, listing.bedrooms))));
  const [bathrooms, setBathrooms] = useState(
    String(
      listing.propertyType === "dat-nen"
        ? 0
        : Math.min(6, Math.max(1, listing.bathrooms || 1)),
    ),
  );
  const [floors, setFloors] = useState(
    String(
      listing.floors ??
        (listing.propertyType === "nha-pho"
          ? 4
          : listing.propertyType === "biet-thu"
            ? 3
            : 1),
    ),
  );
  const [direction, setDirection] = useState<Direction | "">(listing.direction ?? "");
  const [legal, setLegal] = useState<LegalStatus>(listing.legal);
  const [furnished, setFurnished] = useState<boolean>(listing.furnished);

  // Bản vẽ Mặt bằng 2D tùy chỉnh → Tự động dựng Mô hình 3D
  const [blueprintImageUrl, setBlueprintImageUrl] = useState<string>(
    listing.blueprintImageUrl ?? listing.customBlueprint?.sourceImageUrl ?? "",
  );
  const [customBlueprint, setCustomBlueprint] = useState<ArchitecturalBlueprint | null>(
    listing.customBlueprint ?? null,
  );
  const [wallHeightM, setWallHeightM] = useState<number>(
    listing.wallHeightM ?? listing.customBlueprint?.wallHeightM ?? 3.0,
  );
  const [blueprintInferredMeta, setBlueprintInferredMeta] =
    useState<BlueprintInferredMeta | null>(null);
  const [blueprintFocusSeq, setBlueprintFocusSeq] = useState(0);

  // Định vị Vệ tinh GIS & Kích thước lô đất 3D
  const [lat, setLat] = useState(String(listing.lat));
  const [lng, setLng] = useState(String(listing.lng));
  const [bearingDeg, setBearingDeg] = useState<number>(listing.bearingDeg ?? 0);
  const [lotWidthM, setLotWidthM] = useState(String(listing.lotWidthM ?? initialLot.widthM));
  const [lotDepthM, setLotDepthM] = useState(String(listing.lotDepthM ?? initialLot.depthM));

  // Bộ ảnh gắn phòng, Tour 360° & Video Tour
  const [keptPhotos, setKeptPhotos] = useState<KeptPhotoItem[]>(() =>
    listing.images.map((url, idx) => {
      const matchedLinked =
        listing.linkedRooms?.find((lr) => lr.image === url) ?? listing.linkedRooms?.[idx];
      return {
        id: `kept-${idx}-${url}`,
        url,
        roomTag: inferRoomTagFromExistingLabel(matchedLinked?.label, listing.propertyType, idx),
      };
    }),
  );
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [tourPanelOpen, setTourPanelOpen] = useState(
    Boolean(listing.tourScenes?.length || listing.videoUrl),
  );
  const [useSample360, setUseSample360] = useState(false);
  const [customPanoScenes, setCustomPanoScenes] = useState<CustomPanoItem[]>([]);
  const [presetTourScenes, setPresetTourScenes] = useState<TourScene[]>(
    listing.tourScenes ?? [],
  );
  const [uploadingPano, setUploadingPano] = useState(false);
  const [videoUrl, setVideoUrl] = useState(listing.videoUrl ?? "");

  // Tiện ích & Mô tả
  const [amenities, setAmenities] = useState<string[]>(listing.amenities);
  const [description, setDescription] = useState(listing.description);
  const [generating, setGenerating] = useState(false);

  const [submitting, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    slug: string;
    status: "draft" | "pending" | "active";
  } | null>(null);

  const cityInfo = CITIES.find((c) => c.slug === city) ?? CITIES[0];
  const districtName = cityInfo.districts.find((d) => d.slug === district)?.name ?? "";
  const selectedProject = useMemo(
    () => projects.find((p) => p.slug === projectSlug),
    [projects, projectSlug],
  );
  const availableUnitSets = useMemo(
    () => resolveProjectUnitSetsForPicker(selectedProject),
    [selectedProject],
  );

  const isLand = type === "dat-nen";
  const showFloors = type === "nha-pho" || type === "biet-thu" || type === "van-phong";
  const priceVnd = (Number(price) || 0) * (transaction === "ban" ? 1_000_000_000 : 1_000_000);
  const roomTagOptions = useMemo(() => getRoomTagOptions(type), [type]);

  const orderedTaggedPhotos = useMemo(() => {
    const fresh = uploadedPhotos.map((p) => ({ url: p.url, roomTag: p.roomTag }));
    const kept = keptPhotos.map((p) => ({ url: p.url, roomTag: p.roomTag }));
    return [...fresh, ...kept].slice(0, 24);
  }, [uploadedPhotos, keptPhotos]);

  const linkedRooms = useMemo(
    () => buildLinkedRoomsFromTaggedPhotos(orderedTaggedPhotos, type),
    [orderedTaggedPhotos, type],
  );

  const effectiveTourScenes = useMemo(
    () =>
      buildStudioTourScenes({
        propertyType: type,
        useSample360,
        customPanoScenes,
        linkedRooms,
        presetScenes: presetTourScenes,
      }),
    [type, useSample360, customPanoScenes, linkedRooms, presetTourScenes],
  );

  const effectivePhotoCount =
    keptPhotos.length + uploadedPhotos.filter((p) => !p.isDuplicate).length;

  const compliance = useMemo(
    () =>
      checkListingCompliance({
        title,
        description,
        priceVnd,
        area: Number(area) || 0,
        transaction,
        propertyType: type,
        citySlug: city,
        districtSlug: district,
        photoCount: effectivePhotoCount,
      }),
    [title, description, priceVnd, area, transaction, type, city, district, effectivePhotoCount],
  );

  const hasCustomBlueprint = !isLand && Boolean(customBlueprint);
  const effectiveAiScore = Math.min(100, compliance.score + (hasCustomBlueprint ? 10 : 0));

  function handleBlueprintAnalyzed(result: {
    blueprintImageUrl: string;
    blueprint: ArchitecturalBlueprint;
    inferredMeta: BlueprintInferredMeta;
  }) {
    setBlueprintImageUrl(result.blueprintImageUrl);
    setCustomBlueprint(result.blueprint);
    setBlueprintInferredMeta(result.inferredMeta);
    if (
      typeof result.blueprint.wallHeightM === "number" &&
      Number.isFinite(result.blueprint.wallHeightM)
    ) {
      setWallHeightM(result.blueprint.wallHeightM);
    }
    const detectedFloors =
      result.inferredMeta.floors ??
      result.blueprint.levels?.length ??
      result.blueprint.floorCount ??
      1;
    if (detectedFloors >= 2) {
      setFloors(String(Math.min(45, Math.max(1, Math.round(detectedFloors)))));
    }
    setBlueprintFocusSeq((seq) => seq + 1);
  }

  function handleApplyBlueprintMeta(meta: BlueprintInferredMeta) {
    if (meta.area > 0) {
      setArea(String(Math.round(meta.area * 10) / 10));
    }
    if (!isLand) {
      if (type !== "van-phong" && meta.bedrooms >= 0) {
        setBedrooms(String(Math.min(6, Math.max(0, Math.round(meta.bedrooms)))));
      }
      if (meta.bathrooms > 0) {
        setBathrooms(String(Math.min(6, Math.max(1, Math.round(meta.bathrooms)))));
      }
      const inferredFloors =
        meta.floors ?? customBlueprint?.levels?.length ?? customBlueprint?.floorCount;
      if (
        typeof inferredFloors === "number" &&
        Number.isFinite(inferredFloors) &&
        inferredFloors >= 1
      ) {
        setFloors(String(Math.min(45, Math.max(1, Math.round(inferredFloors)))));
      }
    }
    if (meta.lotWidthM > 0) {
      setLotWidthM(String(Math.round(meta.lotWidthM * 10) / 10));
    }
    if (meta.lotDepthM > 0) {
      setLotDepthM(String(Math.round(meta.lotDepthM * 10) / 10));
    }
  }

  function handleClearBlueprint() {
    setBlueprintImageUrl("");
    setCustomBlueprint(null);
    setBlueprintInferredMeta(null);
    setWallHeightM(3.0);
  }

  function handleJumpTo3DPreview() {
    setBlueprintFocusSeq((seq) => seq + 1);
    document
      .getElementById("studio-live-preview-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSelectType(nextType: PropertyType) {
    setType(nextType);
    if (nextType === "dat-nen") {
      setBedrooms("0");
      setBathrooms("0");
      const baseArea = Number(area) || 100;
      const w = baseArea >= 140 ? 6 : 5;
      setLotWidthM(String(w));
      setLotDepthM(String(Math.round((baseArea / w) * 10) / 10));
    } else if (nextType === "van-phong") {
      setBedrooms("0");
      if (bathrooms === "0") setBathrooms("2");
      setFloors("1");
    } else {
      if (bedrooms === "0") setBedrooms("2");
      if (bathrooms === "0") setBathrooms("2");
      if (nextType === "nha-pho" && Number(floors) <= 1) setFloors("4");
      else if (nextType === "biet-thu" && Number(floors) <= 1) setFloors("3");
    }
    setKeptPhotos((prev) =>
      prev.map((p, idx) => ({ ...p, roomTag: defaultRoomTagForIndex(nextType, idx) })),
    );
    setUploadedPhotos((prev) =>
      prev.map((p, idx) => ({ ...p, roomTag: defaultRoomTagForIndex(nextType, idx) })),
    );
  }

  function handleSelectProject(nextSlug: string) {
    setProjectSlug(nextSlug);
    setAppliedUnitSetId(null);
    if (!nextSlug) return;
    const proj = projects.find((p) => p.slug === nextSlug);
    if (!proj) return;
    const targetCity = CITIES.find((c) => c.slug === proj.citySlug) ?? CITIES[0];
    const targetDist =
      targetCity.districts.find((d) => d.slug === proj.districtSlug) ?? targetCity.districts[0];
    setCity(targetCity.slug);
    setDistrict(targetDist.slug);
    setWard(proj.ward);
    setLat(String(proj.lat));
    setLng(String(proj.lng));
    if (proj.bearingDeg !== undefined) {
      setBearingDeg(proj.bearingDeg);
    }
  }

  function applyUnitSetTemplate(unitSet: PropertyImageSet) {
    setAppliedUnitSetId(unitSet.id);
    setType(unitSet.propertyType);
    setBedrooms(String(unitSet.bedrooms));
    setBathrooms(String(Math.max(unitSet.propertyType === "dat-nen" ? 0 : 1, unitSet.bathrooms)));
    setArea(String(unitSet.typicalAreaM2));
    const dims = defaultLotDimsForType(unitSet.propertyType, unitSet.typicalAreaM2);
    setLotWidthM(String(dims.widthM));
    setLotDepthM(String(dims.depthM));
    setFurnished(unitSet.propertyType !== "dat-nen");
    setUploadedPhotos([]);
    setKeptPhotos(
      unitSet.images.slice(0, 6).map((url, idx) => ({
        id: `preset-${unitSet.id}-${idx}`,
        url,
        roomTag: defaultRoomTagForIndex(unitSet.propertyType, idx),
      })),
    );
    if (unitSet.tourScenes.length > 0) {
      setPresetTourScenes(unitSet.tourScenes);
    }
    if (unitSet.videoUrl) {
      setVideoUrl(unitSet.videoUrl);
    }
  }

  function handleResetCoordinatesToArea() {
    if (selectedProject) {
      setLat(String(selectedProject.lat));
      setLng(String(selectedProject.lng));
      if (selectedProject.bearingDeg !== undefined) {
        setBearingDeg(selectedProject.bearingDeg);
      }
      return;
    }
    const center = resolveDistrictCenter(city, district);
    setLat(String(center.lat));
    setLng(String(center.lng));
  }

  function handleAreaChange(val: string) {
    setArea(val);
    const num = Number(val);
    const w = Number(lotWidthM);
    if (isLand && num > 0 && w > 0) {
      setLotDepthM(String(Math.round((num / w) * 100) / 100));
    }
  }

  function handleLotWidthChange(val: string) {
    setLotWidthM(val);
    const w = Number(val);
    const d = Number(lotDepthM);
    if (isLand && w > 0 && d > 0) {
      setArea(String(Math.round(w * d * 10) / 10));
    }
  }

  function handleLotDepthChange(val: string) {
    setLotDepthM(val);
    const w = Number(lotWidthM);
    const d = Number(val);
    if (isLand && w > 0 && d > 0) {
      setArea(String(Math.round(w * d * 10) / 10));
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setUploadError(null);
    const remaining = Math.max(0, 24 - (keptPhotos.length + uploadedPhotos.length));
    const selected = Array.from(fileList).slice(0, Math.min(8, remaining));
    if (selected.length === 0) {
      setUploadError("Đã đạt giới hạn tối đa 24 ảnh cho một tin đăng.");
      return;
    }

    const uploadFd = new FormData();
    uploadFd.set("excludeListingId", listing.id);
    for (const file of selected) {
      uploadFd.append("files", file);
    }

    setUploading(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadFd,
      });
      const payload = (await res.json()) as UploadApiResponse;
      if (!res.ok || !payload.files) {
        setUploadError(payload.error ?? "Không thể tải ảnh lên máy chủ. Vui lòng thử lại.");
        return;
      }

      setUploadedPhotos((prev) => {
        const existingHashes = new Set(prev.map((p) => p.pHash).filter(Boolean));
        const nextItems: UploadedPhoto[] = payload.files!.map((item, idx) => {
          const sameBatchOrPrev = Boolean(item.pHash) && existingHashes.has(item.pHash);
          if (item.pHash) existingHashes.add(item.pHash);
          return {
            id: `${item.url}-${idx}`,
            name: selected[idx]?.name ?? `Ảnh mới ${prev.length + idx + 1}`,
            url: item.url,
            pHash: item.pHash,
            isDuplicate: Boolean(item.duplicateOfListingId) || sameBatchOrPrev,
            duplicateOfListingId: item.duplicateOfListingId,
            roomTag: defaultRoomTagForIndex(type, prev.length + idx),
          };
        });
        return [...prev, ...nextItems].slice(0, 24);
      });
    } catch {
      setUploadError("Lỗi kết nối khi tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePanoramaFiles(fileList: FileList) {
    if (!fileList.length) return;
    setUploadError(null);
    const selected = Array.from(fileList).slice(0, 4);
    const uploadFd = new FormData();
    uploadFd.set("excludeListingId", listing.id);
    for (const file of selected) {
      uploadFd.append("files", file);
    }

    setUploadingPano(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadFd,
      });
      const payload = (await res.json()) as UploadApiResponse;
      if (!res.ok || !payload.files) {
        setUploadError(payload.error ?? "Không thể tải ảnh Panorama 360° lên máy chủ.");
        return;
      }
      setCustomPanoScenes((prev) => [
        ...prev,
        ...payload.files!.map((f, idx) => ({
          id: `${f.url}-${Date.now()}-${idx}`,
          label:
            selected[idx]?.name.replace(/\.[^.]+$/, "") ||
            `Không gian 360° #${prev.length + idx + 1}`,
          src: f.url,
        })),
      ]);
    } catch {
      setUploadError("Lỗi kết nối khi tải ảnh Panorama 360°.");
    } finally {
      setUploadingPano(false);
    }
  }

  async function generateDescription() {
    setGenerating(true);
    await new Promise((r) => setTimeout(r, 350));
    const typeLabel = PROPERTY_TYPE_LABEL[type].toLowerCase();
    const projectBit = selectedProject ? ` thuộc dự án ${selectedProject.name}` : "";
    const specParts = [
      !isLand && Number(bedrooms) > 0 ? `${bedrooms} phòng ngủ` : "",
      !isLand && Number(bathrooms) > 0 ? `${bathrooms} WC` : "",
      showFloors && Number(floors) > 0 ? `kết cấu ${floors} tầng` : "",
      isLand && Number(lotWidthM) > 0 && Number(lotDepthM) > 0
        ? `kích thước lô ${lotWidthM}m × ${lotDepthM}m vuông vức`
        : "",
      direction ? `hướng ${direction} đón gió tự nhiên` : "",
    ].filter(Boolean);

    const parts = [
      `${transaction === "ban" ? "Cần bán" : "Cho thuê"} ${typeLabel}${projectBit}${area ? ` diện tích ${area} m²` : ""}${specParts.length ? ` (${specParts.join(", ")})` : ""} tại khu vực ${districtName}, ${cityInfo.name}.`,
      amenities.length
        ? `Tiện ích & ưu điểm nổi bật: ${amenities.map((a) => a.toLowerCase()).join(", ")}.`
        : "Vị trí thuận tiện, khu dân cư văn minh, an ninh.",
      transaction === "ban"
        ? `Pháp lý ${LEGAL_LABEL[legal].toLowerCase()} rõ ràng, sẵn sàng công chứng sang tên.${!isLand ? (furnished ? " Bàn giao đầy đủ nội thất cao cấp đồng bộ mặt bằng 2D/3D." : " Bàn giao nội thất cơ bản.") : ""}`
        : "Hợp đồng linh hoạt, có thể dọn vào ở ngay. Ưu tiên khách thuê dài hạn.",
      price
        ? `Giá ${transaction === "ban" ? "bán" : "thuê"}: ${formatPrice(priceVnd)}${transaction === "thue" ? "/tháng" : ""}, có thương lượng.`
        : "",
      hasCustomBlueprint
        ? `Đã tích hợp sẵn mô hình nội thất 3D${(customBlueprint?.levels?.length ?? 1) > 1 ? ` ${customBlueprint!.levels!.length} tầng` : ""} dựng trực tiếp từ bản vẽ mặt bằng CAD thực tế.`
        : "",
      "Liên hệ ngay để xem mô hình 3D và đặt lịch xem thực tế.",
    ];
    setDescription(parts.filter(Boolean).join(" "));
    setGenerating(false);
  }

  const finalImageUrls = orderedTaggedPhotos.map((p) => p.url);
  const uploadedUrlsJson = JSON.stringify(finalImageUrls);
  const uploadedHashesJson = JSON.stringify(
    uploadedPhotos.filter((p) => p.pHash).map((p) => ({ url: p.url, pHash: p.pHash })),
  );
  const linkedRoomsJson = JSON.stringify(linkedRooms);
  const tourScenesJson = JSON.stringify(effectiveTourScenes);
  const customBlueprintJson = useMemo(() => {
    if (isLand || !customBlueprint) return "";
    return JSON.stringify(
      syncCustomBlueprintForOutput(customBlueprint, wallHeightM, blueprintImageUrl),
    );
  }, [isLand, customBlueprint, wallHeightM, blueprintImageUrl]);
  const derivedWard = streetAddress.includes(",")
    ? streetAddress.split(",")[1]?.trim() || ward
    : ward;

  function submitListing(saveAsDraft: boolean) {
    if (!formRef.current) return;
    if (!formRef.current.reportValidity()) return;
    setError(null);
    const fd = new FormData(formRef.current);
    fd.set("transaction", transaction);
    fd.set("amenities", amenities.join(","));
    fd.set("saveAsDraft", saveAsDraft ? "1" : "0");
    fd.set("uploadedUrls", uploadedUrlsJson);
    fd.set("uploadedHashes", uploadedHashesJson);
    fd.set("linkedRooms", linkedRoomsJson);
    fd.set("tourScenes", tourScenesJson);
    fd.set("has3dTour", !isLand && effectiveTourScenes.length > 0 ? "1" : "0");
    fd.set("blueprintImageUrl", isLand ? "" : blueprintImageUrl);
    fd.set("customBlueprint", customBlueprintJson);
    fd.set("wallHeightM", hasCustomBlueprint ? String(wallHeightM) : "");
    if (
      !isLand &&
      !showFloors &&
      hasCustomBlueprint &&
      (customBlueprint?.levels?.length ?? customBlueprint?.floorCount ?? 1) > 1
    ) {
      fd.set(
        "floors",
        String(
          Math.max(
            1,
            Number(floors) ||
              customBlueprint?.levels?.length ||
              customBlueprint?.floorCount ||
              1,
          ),
        ),
      );
    }

    startTransition(async () => {
      try {
        const res = await updateListingAction(listing.id, fd);
        if (!res.ok) {
          setError(res.error ?? "Không thể lưu thay đổi tin đăng.");
        } else {
          setSavedResult({
            slug: res.slug ?? listing.slug,
            status: res.status ?? (saveAsDraft ? "draft" : "pending"),
          });
          router.refresh();
        }
      } catch {
        setError("Không thể cập nhật tin đăng lúc này. Vui lòng tải lại trang và thử lại.");
      }
    });
  }

  if (savedResult) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/50 px-6 py-14 text-center">
        <CheckCircle2 className="size-12 text-brand" />
        <h2 className="mt-4 text-xl font-semibold">
          {savedResult.status === "draft"
            ? `Đã lưu nháp tin #${listing.id}`
            : savedResult.status === "active"
              ? `Tin #${listing.id} đã được AI duyệt tự động & hiển thị công khai!`
              : `Đã cập nhật & gửi duyệt lại tin #${listing.id}`}
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted">
          {savedResult.status === "draft"
            ? "Bản nháp cùng cấu hình Mặt bằng 2D/3D đã được lưu an toàn trong mục Tin của tôi."
            : savedResult.status === "active"
              ? "Tin đăng đạt chuẩn điểm chất lượng AI của sàn và đã cập nhật đồng bộ Mặt bằng 2D, Nội thất 3D & Sa bàn Vệ tinh."
              : "Kiểm duyệt viên đã nhận được thông báo và sẽ rà soát tin đăng của bạn trong thời gian sớm nhất."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/tai-khoan/tin-cua-toi"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-strong"
          >
            Về danh sách Tin của tôi <ArrowRight className="size-4" />
          </Link>
          <Link
            href={`/bat-dong-san/${savedResult.slug}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2"
          >
            {savedResult.status === "active" ? "Xem tin công khai" : "Xem trước tin đăng"}
          </Link>
        </div>
      </div>
    );
  }

  const duplicatePhotos = uploadedPhotos.filter((p) => p.isDuplicate);
  const serverDupIds = Array.from(
    new Set(
      uploadedPhotos.map((p) => p.duplicateOfListingId).filter((x): x is string => Boolean(x)),
    ),
  );

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,0.92fr)] lg:items-start">
      {/* CỘT TRÁI: BIỂU MẪU CHỈNH SỬA 2D / 3D / GIS */}
      <form
        ref={formRef}
        className="min-w-0 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          submitListing(false);
        }}
      >
        <input type="hidden" name="uploadedUrls" value={uploadedUrlsJson} suppressHydrationWarning />
        <input
          type="hidden"
          name="uploadedHashes"
          value={uploadedHashesJson}
          suppressHydrationWarning
        />
        <input type="hidden" name="linkedRooms" value={linkedRoomsJson} suppressHydrationWarning />
        <input type="hidden" name="tourScenes" value={tourScenesJson} suppressHydrationWarning />
        <input
          type="hidden"
          name="has3dTour"
          value={!isLand && effectiveTourScenes.length > 0 ? "1" : "0"}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="project"
          value={selectedProject?.name ?? ""}
          suppressHydrationWarning
        />
        <input type="hidden" name="ward" value={derivedWard} suppressHydrationWarning />
        <input
          type="hidden"
          name="blueprintImageUrl"
          value={isLand ? "" : blueprintImageUrl}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="customBlueprint"
          value={customBlueprintJson}
          suppressHydrationWarning
        />
        <input
          type="hidden"
          name="wallHeightM"
          value={hasCustomBlueprint ? String(wallHeightM) : ""}
          suppressHydrationWarning
        />

        {listing.moderationStatus === "rejected" && (
          <div className="rounded-2xl border border-danger/35 bg-danger/10 p-4 text-sm text-danger">
            <p className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Tin bị từ chối:{" "}
                {listing.rejectionReason ||
                  "Vui lòng bổ sung thông tin rõ ràng, tránh từ ngữ cam kết lợi nhuận rồi gửi duyệt lại."}
              </span>
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {error}
          </p>
        )}

        {/* Thanh AI Kiểm duyệt */}
        <div className="rounded-2xl border border-brand/30 bg-brand-soft/45 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
              <ShieldCheck className="size-4" /> Điểm chất lượng tin AI: {effectiveAiScore}/100
            </span>
            <div className="h-2 w-36 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${effectiveAiScore}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                title.trim().length >= 20
                  ? "border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-surface text-muted",
              )}
            >
              {title.trim().length >= 20 ? <Check className="size-3" /> : null}
              Tiêu đề chuẩn SEO
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                effectivePhotoCount >= 3
                  ? "border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-surface text-muted",
              )}
            >
              {effectivePhotoCount >= 3 ? <Check className="size-3" /> : null}
              Từ 3 ảnh thực tế
            </span>
            {!isLand && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5",
                  hasCustomBlueprint
                    ? "border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                    : "border-brand/35 bg-surface text-brand-strong",
                )}
              >
                {hasCustomBlueprint ? (
                  <Check className="size-3" />
                ) : (
                  <Sparkles className="size-3" />
                )}
                {hasCustomBlueprint
                  ? "Đã có bản vẽ 2D → 3D (+10 điểm)"
                  : "Tải bản vẽ mặt bằng 2D → 3D (+10 điểm)"}
              </span>
            )}
          </div>
          {compliance.priceVerdict && (
            <p className="mt-2 text-xs text-foreground/90">
              {formatPriceVerdictMessage(compliance.priceVerdict.message)}
            </p>
          )}
          {compliance.warnings.map((w) => (
            <p
              key={w}
              className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}
            </p>
          ))}
        </div>

        {/* 1. THÔNG TIN CƠ BẢN & DỰ ÁN */}
        <StudioCard
          title="1. Thông tin cơ bản & Dự án"
          subtitle="Cập nhật phân khúc, dự án liên kết, diện tích & giá bán/thuê"
        >
          <div className="grid grid-cols-2 gap-1.5 rounded-full border border-border bg-surface-2 p-1 sm:w-72">
            {(["ban", "thue"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={transaction === t}
                onClick={() => setTransaction(t)}
                className={cn(
                  "rounded-full py-2 text-sm font-semibold transition",
                  transaction === t
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted hover:text-foreground",
                )}
              >
                {t === "ban" ? "Bán" : "Cho thuê"}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Loại BĐS</span>
              <HydratedControl
                hydrated={hydrated}
                display={PROPERTY_TYPE_LABEL[type]}
                className={selectFieldCls}
              >
                <select
                  name="propertyType"
                  value={type}
                  onChange={(e) => handleSelectType(e.target.value as PropertyType)}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {Object.entries(PROPERTY_TYPE_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </label>

            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Thuộc dự án</span>
              <HydratedControl
                hydrated={hydrated}
                display={
                  selectedProject
                    ? `${selectedProject.name} · ${selectedProject.district}`
                    : "Nhà đất độc lập (Ngoài dự án)"
                }
                className={selectFieldCls}
              >
                <select
                  name="projectSlug"
                  value={projectSlug}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="">Nhà đất độc lập (Ngoài dự án)</option>
                  {projects.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name} · {p.district}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </label>
          </div>

          {selectedProject && availableUnitSets.length > 0 && (
            <div className="rounded-2xl border border-brand/30 bg-brand-soft/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-strong">
                  <Building2 className="size-3.5" />
                  Áp dụng gói không gian mẫu dự án ({selectedProject.name})
                </p>
                <span className="text-[11px] text-muted">1-click đồng bộ mẫu căn</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {availableUnitSets.map((uSet) => {
                  const active = appliedUnitSetId === uSet.id;
                  return (
                    <button
                      key={uSet.id}
                      type="button"
                      onClick={() => applyUnitSetTemplate(uSet)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition",
                        active
                          ? "border-brand bg-brand text-white shadow-xs"
                          : "border-border bg-surface text-foreground hover:border-brand/60",
                      )}
                    >
                      <Sparkles className="size-3 shrink-0" />
                      <span>
                        {uSet.unitCode} · {uSet.typicalAreaM2}m²
                        {uSet.bedrooms > 0 ? ` · ${uSet.bedrooms}PN` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Thành phố</span>
              <HydratedControl
                hydrated={hydrated}
                display={cityInfo.name}
                className={selectFieldCls}
              >
                <select
                  name="city"
                  value={city}
                  onChange={(e) => {
                    const nextCity = CITIES.find((c) => c.slug === e.target.value) ?? CITIES[0];
                    const nextDist = nextCity.districts[0].slug;
                    setCity(nextCity.slug);
                    setDistrict(nextDist);
                    if (!selectedProject) {
                      const center = resolveDistrictCenter(nextCity.slug, nextDist);
                      setLat(String(center.lat));
                      setLng(String(center.lng));
                    }
                  }}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {CITIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </label>

            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Khu vực</span>
              <HydratedControl
                hydrated={hydrated}
                display={districtName}
                className={selectFieldCls}
              >
                <select
                  name="district"
                  value={district}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setDistrict(nextDist);
                    if (!selectedProject) {
                      const center = resolveDistrictCenter(city, nextDist);
                      setLat(String(center.lat));
                      setLng(String(center.lng));
                    }
                  }}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  {cityInfo.districts.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="edit-title" className="text-sm font-medium">
                Tiêu đề tin đăng
              </label>
              <button
                type="button"
                onClick={() =>
                  setTitle(
                    suggestListingTitle({
                      transaction,
                      propertyType: type,
                      bedrooms: isLand ? 0 : Number(bedrooms),
                      area: Number(area) || 0,
                      districtName,
                      amenities,
                    }),
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <Sparkles className="size-3.5" /> AI gợi ý tiêu đề
              </button>
            </div>
            <HydratedControl hydrated={hydrated} display={title} className={fieldCls}>
              <input
                required
                id="edit-title"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={fieldCls}
                autoComplete="off"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Địa chỉ (đường, phường/xã)</span>
            <HydratedControl hydrated={hydrated} display={streetAddress} className={fieldCls}>
              <input
                required
                name="streetAddress"
                autoComplete="street-address"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className={fieldCls}
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Diện tích (m²)</span>
              <HydratedControl hydrated={hydrated} display={area} className={fieldCls}>
                <input
                  required
                  name="area"
                  type="number"
                  min={1}
                  step="any"
                  value={area}
                  onChange={(e) => handleAreaChange(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">
                {transaction === "ban" ? "Giá bán (tỷ)" : "Giá thuê (triệu/tháng)"}
              </span>
              <HydratedControl hydrated={hydrated} display={price} className={fieldCls}>
                <input
                  required
                  name="price"
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
          </div>
        </StudioCard>

        {/* 2. CÔNG NĂNG KIẾN TRÚC & PHÁP LÝ */}
        <StudioCard
          title="2. Công năng Kiến trúc & Pháp lý"
          subtitle={
            isLand
              ? "Điều chỉnh kích thước mặt tiền × chiều sâu để cập nhật Trích lục CAD 1/500"
              : "Tải bản vẽ mặt bằng 2D để dựng Mô hình 3D thật hoặc điều chỉnh thông số công năng trực tiếp"
          }
        >
          {!isLand && (
            <BlueprintUploader
              propertyType={type}
              area={Number(area) || undefined}
              bedrooms={Number(bedrooms) || 0}
              bathrooms={Number(bathrooms) || 1}
              floors={showFloors ? Number(floors) || undefined : undefined}
              blueprintImageUrl={blueprintImageUrl}
              customBlueprint={customBlueprint}
              wallHeightM={wallHeightM}
              inferredMeta={blueprintInferredMeta}
              onAnalyzed={handleBlueprintAnalyzed}
              onBlueprintChange={setCustomBlueprint}
              onWallHeightChange={setWallHeightM}
              onApplyInferredMeta={handleApplyBlueprintMeta}
              onClear={handleClearBlueprint}
              onJumpTo3DPreview={handleJumpTo3DPreview}
            />
          )}

          {isLand ? (
            <>
              <input type="hidden" name="bedrooms" value="0" suppressHydrationWarning />
              <input type="hidden" name="bathrooms" value="0" suppressHydrationWarning />
              <input type="hidden" name="furnished" value="false" suppressHydrationWarning />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex h-full flex-col justify-between gap-1.5">
                  <span className="text-sm font-medium">Mặt tiền lô đất (m)</span>
                  <HydratedControl hydrated={hydrated} display={lotWidthM} className={fieldCls}>
                    <input
                      type="number"
                      min={2}
                      max={200}
                      step="0.1"
                      value={lotWidthM}
                      onChange={(e) => handleLotWidthChange(e.target.value)}
                      className={fieldCls}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </label>
                <label className="flex h-full flex-col justify-between gap-1.5">
                  <span className="text-sm font-medium">Chiều sâu lô đất (m)</span>
                  <HydratedControl hydrated={hydrated} display={lotDepthM} className={fieldCls}>
                    <input
                      type="number"
                      min={2}
                      max={300}
                      step="0.1"
                      value={lotDepthM}
                      onChange={(e) => handleLotDepthChange(e.target.value)}
                      className={fieldCls}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </label>
              </div>
            </>
          ) : (
            <div className={cn("grid gap-4", showFloors ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              <label className="flex h-full flex-col justify-between gap-1.5">
                <span className="text-sm font-medium">Phòng ngủ</span>
                <HydratedControl
                  hydrated={hydrated}
                  display={bedrooms === "0" ? "Không có" : `${bedrooms} PN`}
                  className={selectFieldCls}
                >
                  <select
                    name="bedrooms"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className={selectFieldCls}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    {["0", "1", "2", "3", "4", "5", "6"].map((n) => (
                      <option key={n} value={n}>
                        {n === "0" ? "Không có" : `${n} PN`}
                      </option>
                    ))}
                  </select>
                </HydratedControl>
              </label>

              <label className="flex h-full flex-col justify-between gap-1.5">
                <span className="text-sm font-medium">Phòng tắm (WC)</span>
                <HydratedControl
                  hydrated={hydrated}
                  display={`${bathrooms} WC`}
                  className={selectFieldCls}
                >
                  <select
                    name="bathrooms"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className={selectFieldCls}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    {["1", "2", "3", "4", "5", "6"].map((n) => (
                      <option key={n} value={n}>
                        {n} WC
                      </option>
                    ))}
                  </select>
                </HydratedControl>
              </label>

              {showFloors && (
                <label className="flex h-full flex-col justify-between gap-1.5">
                  <span className="text-sm font-medium">Số tầng</span>
                  <HydratedControl hydrated={hydrated} display={floors} className={fieldCls}>
                    <input
                      name="floors"
                      type="number"
                      min={1}
                      max={45}
                      value={floors}
                      onChange={(e) => setFloors(e.target.value)}
                      className={fieldCls}
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    />
                  </HydratedControl>
                </label>
              )}
            </div>
          )}

          <div className={cn("grid items-stretch gap-4", isLand ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Hướng chính</span>
              <HydratedControl
                hydrated={hydrated}
                display={direction ? `Hướng ${direction}` : "Chưa xác định"}
                className={selectFieldCls}
              >
                <select
                  name="direction"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as Direction | "")}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="">Chưa xác định</option>
                  {STUDIO_DIRECTIONS.map((d) => (
                    <option key={d} value={d}>
                      Hướng {d}
                    </option>
                  ))}
                </select>
              </HydratedControl>
            </label>

            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Pháp lý</span>
              <HydratedControl
                hydrated={hydrated}
                display={
                  legal === "so-hong"
                    ? "Sổ hồng / Sổ đỏ"
                    : legal === "hdmb"
                      ? "Hợp đồng mua bán"
                      : "Đang chờ sổ"
                }
                className={selectFieldCls}
              >
                <select
                  name="legal"
                  value={legal}
                  onChange={(e) => setLegal(e.target.value as LegalStatus)}
                  className={selectFieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                >
                  <option value="so-hong">Sổ hồng / Sổ đỏ</option>
                  <option value="hdmb">Hợp đồng mua bán</option>
                  <option value="dang-cho-so">Đang chờ sổ</option>
                </select>
              </HydratedControl>
            </label>

            {!isLand && (
              <label className="flex h-full flex-col justify-between gap-1.5">
                <span className="text-sm font-medium">Tình trạng nội thất</span>
                <HydratedControl
                  hydrated={hydrated}
                  display={furnished ? "Đầy đủ nội thất" : "Nội thất cơ bản"}
                  className={selectFieldCls}
                >
                  <select
                    name="furnished"
                    value={furnished ? "true" : "false"}
                    onChange={(e) => {
                      const next = e.target.value === "true";
                      setFurnished(next);
                      if (next && !amenities.includes("Full nội thất")) {
                        setAmenities((prev) => [...prev, "Full nội thất"]);
                      } else if (!next && amenities.includes("Full nội thất")) {
                        setAmenities((prev) => prev.filter((a) => a !== "Full nội thất"));
                      }
                    }}
                    className={selectFieldCls}
                    suppressHydrationWarning
                    data-lpignore="true"
                    data-1p-ignore="true"
                  >
                    <option value="true">Đầy đủ nội thất</option>
                    <option value="false">Nội thất cơ bản</option>
                  </select>
                </HydratedControl>
              </label>
            )}
          </div>
        </StudioCard>

        {/* 3. ĐỊNH VỊ VỆ TINH GIS & GÓC ĐƯỜNG SA BÀN 3D */}
        <StudioCard
          title="3. Định vị Vệ tinh GIS & Góc đường Sa bàn 3D"
          subtitle="Toạ độ vệ tinh, góc xoay mặt tiền theo trục đường & kích thước lô đất 3D"
          action={
            <button
              type="button"
              onClick={handleResetCoordinatesToArea}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-semibold text-foreground transition hover:border-brand/60 hover:text-brand-strong"
            >
              <RotateCcw className="size-3" /> Đặt lại theo tâm khu vực
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Vĩ độ vệ tinh (Latitude)</span>
              <HydratedControl hydrated={hydrated} display={lat} className={fieldCls}>
                <input
                  name="lat"
                  type="number"
                  step="0.0001"
                  min={-90}
                  max={90}
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Kinh độ vệ tinh (Longitude)</span>
              <HydratedControl hydrated={hydrated} display={lng} className={fieldCls}>
                <input
                  name="lng"
                  type="number"
                  step="0.0001"
                  min={-180}
                  max={180}
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
          </div>

          <div className="rounded-2xl border border-border bg-surface-2/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="edit-bearing-slider"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground"
              >
                <Compass className="size-3.5 text-brand" />
                Góc xoay mặt tiền theo trục đường (°)
              </label>
              <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-xs font-bold text-brand-strong">
                {bearingDeg > 0 ? `+${bearingDeg}°` : `${bearingDeg}°`}
              </span>
            </div>
            <input
              id="edit-bearing-slider"
              name="bearingDeg"
              type="range"
              min={-90}
              max={90}
              step={1}
              value={bearingDeg}
              onChange={(e) => setBearingDeg(Number(e.target.value))}
              className="mt-2.5 h-2 w-full cursor-pointer accent-brand"
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Chiều rộng lô đất 3D (m)</span>
              <HydratedControl hydrated={hydrated} display={lotWidthM} className={fieldCls}>
                <input
                  name="lotWidthM"
                  type="number"
                  min={2}
                  max={500}
                  step="0.1"
                  value={lotWidthM}
                  onChange={(e) => handleLotWidthChange(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
            <label className="flex h-full flex-col justify-between gap-1.5">
              <span className="text-sm font-medium">Chiều sâu lô đất 3D (m)</span>
              <HydratedControl hydrated={hydrated} display={lotDepthM} className={fieldCls}>
                <input
                  name="lotDepthM"
                  type="number"
                  min={2}
                  max={500}
                  step="0.1"
                  value={lotDepthM}
                  onChange={(e) => handleLotDepthChange(e.target.value)}
                  className={fieldCls}
                  suppressHydrationWarning
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </HydratedControl>
            </label>
          </div>
        </StudioCard>

        {/* 4. BỘ ẢNH GẮN KẾT TỪNG PHÒNG, TOUR 360° & VIDEO TOUR */}
        <StudioCard
          title="4. Bộ ảnh gắn kết từng phòng, Tour 360° & Video Tour"
          subtitle="Ảnh mới hoặc ảnh hiện tại đều có thể gắn nhãn phòng để đồng bộ với Mặt bằng 2D/3D"
        >
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-border bg-surface px-6 py-7 text-center text-sm text-muted transition hover:border-brand",
              uploading && "pointer-events-none opacity-70",
            )}
          >
            {uploading ? (
              <Loader2 className="size-7 animate-spin text-brand" />
            ) : (
              <ImagePlus className="size-7 text-brand" />
            )}
            <span>
              <span className="font-semibold text-foreground">
                {uploading ? "Đang tải lên & nén WebP…" : "Tải thêm ảnh mới"}
              </span>{" "}
              {!uploading && "(tối đa 8MB/ảnh)"}
            </span>
            <span className="text-xs">
              Ảnh mới tải lên sẽ được đặt làm ảnh bìa, kiểm tra pHash và gắn trực tiếp vào sơ đồ phòng
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              disabled={uploading}
              className="sr-only"
              suppressHydrationWarning
              data-lpignore="true"
              data-1p-ignore="true"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {uploadError && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              <AlertTriangle className="size-4 shrink-0" />
              {uploadError}
            </p>
          )}

          {duplicatePhotos.length > 0 && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
              <AlertTriangle className="size-4 shrink-0" />
              {serverDupIds.length > 0
                ? `Phát hiện ảnh trùng lặp với tin #${serverDupIds.join(", #")} trên hệ thống (Server pHash).`
                : `Phát hiện ${duplicatePhotos.length} ảnh trùng lặp trong bộ ảnh mới tải.`}
            </p>
          )}

          {(uploadedPhotos.length > 0 || keptPhotos.length > 0) && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {uploadedPhotos.map((p, idx) => (
                <div
                  key={p.id}
                  className={cn(
                    "overflow-hidden rounded-xl border bg-surface-2/40",
                    p.isDuplicate ? "border-amber-500 ring-2 ring-amber-500/50" : "border-brand",
                  )}
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={p.name} className="h-full w-full object-cover" />
                    {idx === 0 && !p.isDuplicate && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                        Ảnh mới · Bìa
                      </span>
                    )}
                    {p.isDuplicate && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-black">
                        {p.duplicateOfListingId ? `Trùng #${p.duplicateOfListingId}` : "Ảnh trùng"}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setUploadedPhotos((prev) => prev.filter((x) => x.id !== p.id))
                      }
                      aria-label={`Xoá ảnh mới ${p.name}`}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <div className="border-t border-border p-2">
                    <label className="sr-only" htmlFor={`edit-uploaded-room-tag-${idx}`}>
                      Không gian phòng của ảnh mới {idx + 1}
                    </label>
                    <select
                      id={`edit-uploaded-room-tag-${idx}`}
                      name={`uploadedRoomTag_${idx}`}
                      aria-label={`Không gian phòng của ảnh mới ${idx + 1}`}
                      value={p.roomTag}
                      onChange={(e) =>
                        setUploadedPhotos((prev) =>
                          prev.map((item) =>
                            item.id === p.id ? { ...item, roomTag: e.target.value } : item,
                          ),
                        )
                      }
                      className="h-8 w-full truncate rounded-lg border border-border bg-surface pl-2 pr-7 text-xs font-medium text-foreground outline-none focus:border-brand"
                      suppressHydrationWarning
                      data-lpignore="true"
                      data-1p-ignore="true"
                    >
                      {roomTagOptions.map((opt) => (
                        <option key={opt.tagId} value={opt.tagId}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}

              {keptPhotos.map((kp, idx) => (
                <div
                  key={kp.id}
                  className="overflow-hidden rounded-xl border border-border bg-surface-2/40"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={kp.url}
                      alt={`Ảnh hiện tại ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {uploadedPhotos.length === 0 && idx === 0 && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold">
                        Ảnh bìa
                      </span>
                    )}
                    {keptPhotos.length + uploadedPhotos.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setKeptPhotos((prev) => prev.filter((item) => item.id !== kp.id))
                        }
                        aria-label={`Xoá ảnh hiện tại ${idx + 1}`}
                        className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="border-t border-border p-2">
                    <label className="sr-only" htmlFor={`edit-kept-room-tag-${idx}`}>
                      Không gian phòng của ảnh hiện tại {idx + 1}
                    </label>
                    <HydratedControl
                      hydrated={hydrated}
                      display={roomTagOptions.find((o) => o.tagId === kp.roomTag)?.label ?? kp.roomTag}
                      className="h-8 w-full truncate rounded-lg border border-border bg-surface pl-2 pr-7 text-xs font-medium text-foreground outline-none focus:border-brand"
                    >
                      <select
                        id={`edit-kept-room-tag-${idx}`}
                        name={`keptRoomTag_${idx}`}
                        aria-label={`Không gian phòng của ảnh hiện tại ${idx + 1}`}
                        value={kp.roomTag}
                        onChange={(e) =>
                          setKeptPhotos((prev) =>
                            prev.map((item) =>
                              item.id === kp.id ? { ...item, roomTag: e.target.value } : item,
                            ),
                          )
                        }
                        className="h-8 w-full truncate rounded-lg border border-border bg-surface pl-2 pr-7 text-xs font-medium text-foreground outline-none focus:border-brand"
                        suppressHydrationWarning
                        data-lpignore="true"
                        data-1p-ignore="true"
                      >
                        {roomTagOptions.map((opt) => (
                          <option key={opt.tagId} value={opt.tagId}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </HydratedControl>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Hộp Studio Tour 360° & Video Tour */}
          <div className="rounded-2xl border border-border bg-surface-2/50">
            <button
              type="button"
              onClick={() => setTourPanelOpen((v) => !v)}
              aria-expanded={tourPanelOpen}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <Globe2 className="size-4 text-brand" />
                <span>Studio Không gian 360° WebGL &amp; Video Walkthrough</span>
                {(effectiveTourScenes.length > 0 || videoUrl.trim()) && (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-strong">
                    {effectiveTourScenes.length > 0 ? `${effectiveTourScenes.length} cảnh 360°` : ""}
                    {effectiveTourScenes.length > 0 && videoUrl.trim() ? " · " : ""}
                    {videoUrl.trim() ? "Có Video" : ""}
                  </span>
                )}
              </span>
              {tourPanelOpen ? (
                <ChevronUp className="size-4 text-muted" />
              ) : (
                <ChevronDown className="size-4 text-muted" />
              )}
            </button>

            {tourPanelOpen && (
              <div className="space-y-4 border-t border-border p-4">
                {!isLand && (
                  <>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-3">
                      <input
                        id="edit-use-sample-360"
                        name="useSample360"
                        type="checkbox"
                        checked={useSample360}
                        onChange={(e) => setUseSample360(e.target.checked)}
                        className="mt-0.5 size-4 accent-brand"
                        suppressHydrationWarning
                        data-lpignore="true"
                        data-1p-ignore="true"
                      />
                      <span className="text-xs leading-relaxed">
                        <strong className="block text-foreground">
                          Sử dụng không gian 360° mẫu theo loại hình ({PROPERTY_TYPE_LABEL[type]})
                        </strong>
                        <span className="text-muted">
                          Kết hợp panorama 360° chuẩn phân khúc cùng cổng đi tới các phòng bạn đã gắn ảnh.
                        </span>
                      </span>
                    </label>

                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Tải thêm ảnh Panorama 360° Equirectangular (2:1)
                        </span>
                        <button
                          type="button"
                          disabled={uploadingPano}
                          onClick={() =>
                            triggerDetachedFilePicker(
                              "image/jpeg,image/png,image/webp,image/avif",
                              true,
                              (files) => {
                                void handlePanoramaFiles(files);
                              },
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-3 py-1.5 text-xs font-semibold text-brand-strong transition hover:bg-brand hover:text-white disabled:opacity-60"
                        >
                          {uploadingPano ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Upload className="size-3.5" />
                          )}
                          Tải ảnh Panorama 360°
                        </button>
                      </div>

                      {customPanoScenes.length > 0 && (
                        <div className="space-y-2">
                          {customPanoScenes.map((sc) => (
                            <div
                              key={sc.id}
                              className="flex items-center gap-2.5 rounded-xl border border-border bg-surface p-2"
                            >
                              <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-border">
                                <Image
                                  src={sc.src}
                                  alt={sc.label}
                                  fill
                                  sizes="64px"
                                  className="object-cover"
                                />
                              </div>
                              <input
                                id={`edit-pano-label-${sc.id}`}
                                name="customPanoLabel"
                                aria-label="Tên không gian 360 độ"
                                value={sc.label}
                                onChange={(e) =>
                                  setCustomPanoScenes((prev) =>
                                    prev.map((item) =>
                                      item.id === sc.id ? { ...item, label: e.target.value } : item,
                                    ),
                                  )
                                }
                                className="h-8 flex-1 rounded-lg border border-border bg-surface-2 px-2.5 text-xs"
                                suppressHydrationWarning
                                data-lpignore="true"
                                data-1p-ignore="true"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPanoScenes((prev) => prev.filter((x) => x.id !== sc.id))
                                }
                                aria-label="Xoá cảnh 360"
                                className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Video className="size-3.5 text-brand" />
                    Video Walkthrough URL
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <HydratedControl
                      hydrated={hydrated}
                      display={videoUrl}
                      placeholder="VD: /videos/tour-metropole.mp4 hoặc https://..."
                      wrapperClassName="min-w-0 flex-1"
                      className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                    >
                      <input
                        name="videoUrl"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="VD: /videos/tour-metropole.mp4 hoặc https://..."
                        className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs outline-none focus:border-brand"
                        suppressHydrationWarning
                        data-lpignore="true"
                        data-1p-ignore="true"
                      />
                    </HydratedControl>
                    {!videoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setVideoUrl(
                            selectedProject?.videoUrl ||
                              (type === "biet-thu" || type === "nha-pho"
                                ? VIDEO_TOURS.tourVilla
                                : VIDEO_TOURS.tourMetropole),
                          )
                        }
                        className="rounded-xl border border-border bg-surface px-3 text-xs font-semibold hover:border-brand/50"
                      >
                        Dùng Video mẫu
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
            {!tourPanelOpen && (
              <input type="hidden" name="videoUrl" value={videoUrl} suppressHydrationWarning />
            )}
          </div>
        </StudioCard>

        {/* 5. TIỆN ÍCH & MÔ TẢ CHI TIẾT */}
        <StudioCard
          title="5. Tiện ích & Mô tả AI"
          subtitle="Biên tập mô tả chi tiết chuẩn kiểm duyệt sàn"
        >
          <div className="flex flex-wrap gap-2">
            {STUDIO_AMENITIES.map((a) => {
              const on = amenities.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setAmenities((list) => (on ? list.filter((x) => x !== a) : [...list, a]))
                  }
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                    on
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-border hover:border-foreground/30",
                  )}
                >
                  {a}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <HydratedControl
              hydrated={hydrated}
              display={description}
              className="min-h-[206px] w-full rounded-xl border border-border bg-surface p-3 pb-14 text-sm leading-relaxed outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
              multiline
            >
              <textarea
                required
                name="description"
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="min-h-[206px] w-full rounded-xl border border-border bg-surface p-3 pb-14 text-sm leading-relaxed outline-none transition focus:border-brand focus:ring-4 focus:ring-ring"
                suppressHydrationWarning
                data-lpignore="true"
                data-1p-ignore="true"
              />
            </HydratedControl>
            <button
              type="button"
              onClick={generateDescription}
              disabled={generating}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-brand-strong disabled:opacity-70"
            >
              {generating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              AI viết lại mô tả
            </button>
          </div>
        </StudioCard>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting || uploading || uploadingPano}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-white shadow-card transition hover:bg-brand-strong disabled:opacity-60"
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Lưu &amp; Gửi duyệt lại
          </button>
          <button
            type="button"
            disabled={submitting || uploading || uploadingPano}
            onClick={() => submitListing(true)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface px-6 text-sm font-semibold transition hover:border-brand hover:text-brand-strong disabled:opacity-60"
          >
            <Save className="size-4" /> Lưu nháp
          </button>
        </div>
      </form>

      {/* CỘT PHẢI: STICKY LIVE INTERACTIVE 2D / 3D / THỬA ĐẤT PREVIEW STUDIO */}
      <StudioLivePreviewPanel
        propertyType={type}
        areaInput={area}
        bedrooms={isLand ? 0 : Number(bedrooms) || 0}
        bathrooms={isLand ? 0 : Number(bathrooms) || 1}
        floors={
          showFloors ||
          (customBlueprint?.levels?.length ?? customBlueprint?.floorCount ?? 1) > 1
            ? Number(floors) ||
              customBlueprint?.levels?.length ||
              customBlueprint?.floorCount ||
              undefined
            : undefined
        }
        direction={direction || undefined}
        legal={legal}
        title={title}
        streetAddress={streetAddress}
        districtName={districtName}
        cityName={cityInfo.name}
        priceVnd={priceVnd}
        hasPriceInput={Boolean(price.trim())}
        roomImages={finalImageUrls}
        linkedRooms={linkedRooms}
        tourSceneCount={effectiveTourScenes.length}
        hasVideo={Boolean(videoUrl.trim())}
        lat={lat}
        lng={lng}
        bearingDeg={bearingDeg}
        lotWidthM={lotWidthM}
        lotDepthM={lotDepthM}
        projectName={selectedProject?.name}
        customBlueprint={customBlueprint}
        blueprintImageUrl={blueprintImageUrl}
        wallHeightM={wallHeightM}
        blueprintFocusSeq={blueprintFocusSeq}
      />
    </div>
  );
}
