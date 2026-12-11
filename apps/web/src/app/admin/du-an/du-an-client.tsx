"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Box,
  Building2,
  Compass,
  Eye,
  EyeOff,
  ExternalLink,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { AdminNotice, StatusBadge } from "@/components/admin/admin-ui";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/admin/data-table";
import { adminDeleteProjectAction, adminSaveProjectAction } from "@/lib/admin-actions";
import type { AdminProjectWithCount } from "@/lib/admin-queries";
import { IMAGES, PANORAMA_ATLAS, VIDEO_TOURS } from "@/lib/data/images";
import { CITIES } from "@/lib/data/locations";
import { PROJECT_STATUS_LABEL } from "@/lib/data/projects";
import type { ProjectStatus, ProjectTowerSpec, TourScene } from "@/lib/types";
import { cn, slugify } from "@/lib/utils";

const Tower3DExplorer = dynamic(
  () => import("@/components/three/tower-3d-explorer").then((m) => m.Tower3DExplorer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[380px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-[#0C1017] text-white">
        <Loader2 className="size-7 animate-spin text-[#E6C783]" />
        <p className="text-xs font-semibold text-white/90">
          Đang dựng mô hình Quần thể Toà tháp 3D WebGL…
        </p>
      </div>
    ),
  },
);

const COVER_OPTIONS = [
  { label: "Tháp căn hộ hiện đại", value: IMAGES.aptTower },
  { label: "Sân thượng Penthouse", value: IMAGES.penthouseTerrace },
  { label: "Phòng khách Panorama", value: IMAGES.panoramaLiving },
  { label: "Căn hộ ven biển", value: IMAGES.beachCondo },
  { label: "Biệt thự Indochine Hà Nội", value: IMAGES.hanoiIndochine },
  { label: "Biệt thự hồ bơi", value: IMAGES.villaPool },
];

const DISTRICT_CENTERS: Record<string, [number, number]> = {
  "quan-1": [10.7756, 106.7019],
  "quan-3": [10.7844, 106.6844],
  "thu-duc": [10.7872, 106.7295],
  "quan-7": [10.7295, 106.7218],
  "binh-thanh": [10.7992, 106.7175],
  "phu-nhuan": [10.7998, 106.6805],
  "go-vap": [10.8386, 106.6652],
  "tay-ho": [21.0585, 105.8122],
  "cau-giay": [21.0338, 105.7945],
  "nam-tu-liem": [21.0152, 105.7688],
  "ba-dinh": [21.0341, 105.8195],
  "hoan-kiem": [21.0285, 105.8542],
  "son-tra": [16.0615, 108.2385],
  "ngu-hanh-son": [16.0125, 108.2512],
  "hai-chau": [16.0598, 108.2195],
};

function resolveCenter(citySlug: string, districtSlug: string): { lat: number; lng: number } {
  const pair = DISTRICT_CENTERS[districtSlug];
  if (pair) return { lat: pair[0], lng: pair[1] };
  const city = CITIES.find((c) => c.slug === citySlug) ?? CITIES[0];
  return { lat: city.center[1], lng: city.center[0] };
}

interface UploadApiResponse {
  files?: Array<{
    url: string;
    pHash: string;
    width: number;
    height: number;
  }>;
  error?: string;
}

interface ProjectFormState {
  id?: string;
  slug: string;
  name: string;
  developer: string;
  status: ProjectStatus;
  handover: string;
  scale: string;
  priceMillionPerM2: string;
  citySlug: string;
  districtSlug: string;
  ward: string;
  address: string;
  coverImage: string;
  images: string[];
  videoUrl: string;
  enable360Tour: boolean;
  existingTourScenes?: TourScene[];
  lat: string;
  lng: string;
  bearingDeg: number;
  lotWidthM: string;
  lotDepthM: string;
  customTowers: ProjectTowerSpec[];
  highlightsText: string;
  description: string;
}

function createEmptyForm(): ProjectFormState {
  const defaultCity = CITIES[0];
  const defaultDistrict = defaultCity.districts[2];
  const center = resolveCenter(defaultCity.slug, defaultDistrict.slug);
  return {
    slug: "",
    name: "",
    developer: "",
    status: "dang-ban-giao",
    handover: "Dự kiến bàn giao Q4/2026",
    scale: "5 ha · 2 toà tháp · 900 căn hộ",
    priceMillionPerM2: "85",
    citySlug: defaultCity.slug,
    districtSlug: defaultDistrict.slug,
    ward: "Phường An Khánh",
    address: "",
    coverImage: IMAGES.aptTower,
    images: [IMAGES.aptTower, IMAGES.penthouseTerrace, IMAGES.panoramaLiving],
    videoUrl: VIDEO_TOURS.tourMetropole,
    enable360Tour: true,
    lat: String(center.lat),
    lng: String(center.lng),
    bearingDeg: 0,
    lotWidthM: "95",
    lotDepthM: "120",
    customTowers: [
      { name: "Tháp A", floors: 28 },
      { name: "Tháp B", floors: 24 },
    ],
    highlightsText: "Pháp lý sổ hồng sở hữu lâu dài\nTiện ích nội khu chuẩn 5 sao",
    description: "",
  };
}

function projectToForm(p: AdminProjectWithCount): ProjectFormState {
  const gallery =
    p.images && p.images.length > 0
      ? [p.coverImage, ...p.images.filter((img) => img !== p.coverImage)]
      : [p.coverImage];
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    developer: p.developer,
    status: p.status,
    handover: p.handover,
    scale: p.scale,
    priceMillionPerM2: String(Math.round(p.priceFromPerM2 / 1_000_000)),
    citySlug: p.citySlug,
    districtSlug: p.districtSlug,
    ward: p.ward,
    address: p.address,
    coverImage: p.coverImage,
    images: gallery,
    videoUrl: p.videoUrl ?? "",
    enable360Tour: Boolean(p.tourScenes && p.tourScenes.length > 0),
    existingTourScenes: p.tourScenes,
    lat: String(p.lat),
    lng: String(p.lng),
    bearingDeg: p.bearingDeg ?? 0,
    lotWidthM: String(p.lotWidthM ?? 95),
    lotDepthM: String(p.lotDepthM ?? 120),
    customTowers: p.customTowers ? p.customTowers.map((t) => ({ ...t })) : [],
    highlightsText: p.highlights.join("\n"),
    description: p.description,
  };
}

function buildProjectTourScenesFromGallery(
  projectName: string,
  images: string[],
  existing?: TourScene[],
): TourScene[] {
  if (existing && existing.length > 0) return existing;
  const cover = images[0] ?? IMAGES.aptTower;
  const masterplan = images[1] ?? IMAGES.panoramaLiving;
  const amenity = images[2] ?? IMAGES.penthouseTerrace;

  return [
    {
      roomId: "panorama",
      label: `Toàn cảnh 360° ${projectName || "Dự án"}`,
      src: PANORAMA_ATLAS.metropole,
      hint: "Góc nhìn toàn cảnh 360° không gian dự án & trục kết nối đô thị",
      hotspots: [
        { targetIndex: 1, label: "→ Phối cảnh tổng thể", yaw: 36, pitch: -8 },
        { targetIndex: 2, label: "↗ Quy hoạch & Cảnh quan", yaw: -46, pitch: -7 },
      ],
    },
    {
      roomId: "cover",
      label: `Phối cảnh kiến trúc · ${projectName || "Dự án"}`,
      src: cover,
      hint: "Phối cảnh mặt đứng & khối đế thương mại",
      hotspots: [
        { targetIndex: 2, label: "→ Quy hoạch & Cảnh quan", yaw: 36, pitch: -8 },
        { targetIndex: 0, label: "← Toàn cảnh 360°", yaw: -135, pitch: -6 },
      ],
    },
    {
      roomId: "masterplan",
      label: "Trục cảnh quan & Quy hoạch nội khu",
      src: masterplan,
      hint: "Không gian cây xanh, đường dạo bộ và mặt nước nội khu",
      hotspots: [
        { targetIndex: 3, label: "→ Tổ hợp tiện ích", yaw: 36, pitch: -8 },
        { targetIndex: 1, label: "← Phối cảnh kiến trúc", yaw: -135, pitch: -6 },
      ],
    },
    {
      roomId: "amenity",
      label: "Tổ hợp tiện ích đặc quyền cư dân",
      src: amenity,
      hint: "Hồ bơi tràn bờ, phòng gym & lounge tiêu chuẩn 5 sao",
      hotspots: [
        { targetIndex: 0, label: "→ Toàn cảnh 360°", yaw: 36, pitch: -8 },
        { targetIndex: 2, label: "← Quy hoạch nội khu", yaw: -135, pitch: -6 },
      ],
    },
  ];
}

export function DuAnClient({ projects }: { projects: AdminProjectWithCount[] }) {
  const router = useRouter();
  const [form, setForm] = useState<ProjectFormState | null>(null);
  const [show3dPreview, setShow3dPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedCity = form
    ? (CITIES.find((c) => c.slug === form.citySlug) ?? CITIES[0])
    : CITIES[0];
  const selectedDistrict =
    selectedCity.districts.find((d) => d.slug === form?.districtSlug) ?? selectedCity.districts[0];

  function openForm(nextForm: ProjectFormState) {
    setUploadError(null);
    setShow3dPreview(false);
    setForm(nextForm);
  }

  async function handleUploadImages(fileList: FileList | null) {
    if (!fileList?.length || !form) return;
    setUploadError(null);
    const remaining = Math.max(0, 12 - form.images.length);
    const selected = Array.from(fileList).slice(0, Math.min(8, remaining));
    if (selected.length === 0) {
      setUploadError("Bộ ảnh dự án tối đa 12 ảnh.");
      return;
    }

    const fd = new FormData();
    for (const file of selected) {
      fd.append("files", file);
    }

    setUploading(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const payload = (await res.json()) as UploadApiResponse;
      if (!res.ok || !payload.files) {
        setUploadError(payload.error ?? "Không thể tải ảnh dự án lên máy chủ.");
        return;
      }
      const newUrls = payload.files.map((f) => f.url);
      setForm((prev) => {
        if (!prev) return prev;
        const merged = Array.from(new Set([...prev.images, ...newUrls])).slice(0, 12);
        return {
          ...prev,
          coverImage: merged[0] ?? prev.coverImage,
          images: merged,
        };
      });
    } catch {
      setUploadError("Lỗi kết nối khi tải ảnh WebP lên máy chủ.");
    } finally {
      setUploading(false);
    }
  }

  function addPresetImage(url: string) {
    if (!form) return;
    if (form.images.includes(url)) {
      setCoverImage(url);
      return;
    }
    const nextImages = [...form.images, url].slice(0, 12);
    setForm({
      ...form,
      coverImage: nextImages[0] ?? url,
      images: nextImages,
    });
  }

  function setCoverImage(url: string) {
    if (!form) return;
    const ordered = [url, ...form.images.filter((u) => u !== url)];
    setForm({
      ...form,
      coverImage: url,
      images: ordered,
    });
  }

  function removeProjectImage(url: string) {
    if (!form || form.images.length <= 1) return;
    const remaining = form.images.filter((u) => u !== url);
    setForm({
      ...form,
      coverImage: remaining[0] ?? IMAGES.aptTower,
      images: remaining,
    });
  }

  function addTower() {
    if (!form || form.customTowers.length >= 4) return;
    const nextLetter = String.fromCharCode(65 + form.customTowers.length);
    setForm({
      ...form,
      customTowers: [...form.customTowers, { name: `Tháp ${nextLetter}`, floors: 24 }],
    });
  }

  function updateTower(index: number, patch: Partial<ProjectTowerSpec>) {
    if (!form) return;
    setForm({
      ...form,
      customTowers: form.customTowers.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    });
  }

  function removeTower(index: number) {
    if (!form) return;
    setForm({
      ...form,
      customTowers: form.customTowers.filter((_, i) => i !== index),
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setNotice(null);

    const orderedImages = [
      form.coverImage,
      ...form.images.filter((img) => img !== form.coverImage),
    ].filter(Boolean);

    const tourScenes = form.enable360Tour
      ? buildProjectTourScenesFromGallery(form.name, orderedImages, form.existingTourScenes)
      : [];

    startTransition(async () => {
      try {
        const res = await adminSaveProjectAction({
          id: form.id,
          slug: form.slug,
          name: form.name,
          developer: form.developer,
          status: form.status,
          handover: form.handover,
          scale: form.scale,
          priceFromPerM2: Math.max(1, Number(form.priceMillionPerM2) || 65) * 1_000_000,
          citySlug: form.citySlug,
          districtSlug: form.districtSlug,
          ward: form.ward,
          address: form.address,
          lat: Number(form.lat),
          lng: Number(form.lng),
          bearingDeg: form.bearingDeg,
          lotWidthM: Number(form.lotWidthM) || undefined,
          lotDepthM: Number(form.lotDepthM) || undefined,
          customTowers: form.customTowers,
          coverImage: orderedImages[0] ?? form.coverImage,
          images: orderedImages,
          videoUrl: form.videoUrl.trim(),
          tourScenes,
          highlights: form.highlightsText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          description: form.description,
        });
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Không thể lưu dự án." });
          return;
        }
        setForm(null);
        setShow3dPreview(false);
        setNotice({
          tone: "success",
          message: form.id
            ? `Đã cập nhật dự án "${form.name}" kèm cấu hình 3D & GIS.`
            : `Đã thêm mới dự án "${form.name}" kèm mô hình Toà tháp 3D & GIS.`,
        });
        router.refresh();
      } catch {
        setNotice({
          tone: "error",
          message: "Không thể lưu dự án. Vui lòng kiểm tra quyền truy cập.",
        });
      }
    });
  }

  function handleDelete(project: AdminProjectWithCount) {
    if (!window.confirm(`Xoá dự án "${project.name}" khỏi hệ thống?`)) return;
    setNotice(null);
    startTransition(async () => {
      try {
        const res = await adminDeleteProjectAction(project.id);
        if (!res.ok) {
          setNotice({ tone: "error", message: res.error ?? "Xoá dự án thất bại." });
          return;
        }
        setNotice({ tone: "success", message: `Đã xoá dự án "${project.name}".` });
        router.refresh();
      } catch {
        setNotice({ tone: "error", message: "Không thể xoá dự án." });
      }
    });
  }

  const columns: DataTableColumn<AdminProjectWithCount>[] = [
    {
      key: "name",
      header: "Dự án",
      sortValue: (p) => p.name,
      csvHeader: "Tên dự án",
      csvValue: (p) => p.name,
      render: (p) => (
        <div className="flex min-w-[185px] max-w-[240px] items-center gap-2.5 xl:max-w-[300px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.coverImage}
            alt={p.name}
            className="size-10 shrink-0 rounded-xl border border-border object-cover"
          />
          <div className="min-w-0">
            <p className="truncate font-semibold" title={p.name}>
              {p.name}
            </p>
            <p
              className="truncate text-xs text-muted"
              title={`CĐT: ${p.developer} · ${p.district}, ${p.city}`}
            >
              CĐT: <strong className="text-foreground">{p.developer}</strong> · {p.district},{" "}
              {p.city}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "price",
      header: "Đơn giá từ",
      sortValue: (p) => p.priceFromPerM2,
      csvHeader: "Đơn giá (triệu/m2)",
      csvValue: (p) => Math.round(p.priceFromPerM2 / 1_000_000),
      render: (p) => (
        <span className="whitespace-nowrap font-bold tabular-nums text-brand-strong">
          {Math.round(p.priceFromPerM2 / 1_000_000)} triệu/m²
        </span>
      ),
    },
    {
      key: "status",
      header: "Trạng thái & Bàn giao",
      sortValue: (p) => p.status,
      csvHeader: "Trạng thái",
      csvValue: (p) => PROJECT_STATUS_LABEL[p.status],
      render: (p) => (
        <div className="max-w-[150px] space-y-1">
          <StatusBadge
            tone={
              p.status === "da-ban-giao"
                ? "success"
                : p.status === "dang-ban-giao"
                  ? "info"
                  : "warn"
            }
          >
            {PROJECT_STATUS_LABEL[p.status]}
          </StatusBadge>
          <p className="truncate text-[11px] text-muted" title={p.handover}>
            {p.handover}
          </p>
        </div>
      ),
    },
    {
      key: "scale",
      header: "Quy mô, 3D & Tin liên kết",
      sortValue: (p) => p.listingCount,
      csvHeader: "Quy mô",
      csvValue: (p) => p.scale,
      render: (p) => (
        <div className="max-w-[200px] xl:max-w-[240px]">
          <p className="truncate text-xs" title={p.scale}>
            {p.scale}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <span className="whitespace-nowrap">{p.listingCount} tin liên kết</span>
            {p.customTowers && p.customTowers.length > 0 && (
              <span
                className="max-w-full truncate rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand-strong"
                title={`3D: ${p.customTowers.map((t) => `${t.name} (${t.floors}T)`).join(" · ")}`}
              >
                3D: {p.customTowers.map((t) => `${t.name} (${t.floors}T)`).join(" · ")}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (p) => (
        <div className="flex justify-end gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => openForm(projectToForm(p))}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-surface-2"
          >
            <Pencil className="size-3.5 shrink-0 text-brand" /> Sửa
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleDelete(p)}
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-danger hover:bg-danger/10 disabled:opacity-50"
            title="Xoá dự án"
          >
            <Trash2 className="size-3.5" />
          </button>
          <Link
            href={`/du-an/${p.slug}`}
            target="_blank"
            title="Xem trang dự án"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-muted hover:bg-surface-2 hover:text-brand"
          >
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      ),
    },
  ];

  const filters: DataTableFilter<AdminProjectWithCount>[] = [
    {
      key: "status",
      label: "Tiến độ",
      getValue: (p) => p.status,
      options: [
        { value: "da-ban-giao", label: "Đã bàn giao" },
        { value: "dang-ban-giao", label: "Đang bàn giao" },
        { value: "sap-mo-ban", label: "Sắp mở bán" },
      ],
    },
    {
      key: "city",
      label: "Thành phố",
      getValue: (p) => p.citySlug,
      options: CITIES.map((c) => ({ value: c.slug, label: c.shortName })),
    },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <AdminNotice tone={notice.tone} message={notice.message} onClose={() => setNotice(null)} />
      )}

      <DataTable
        data={projects}
        getRowId={(p) => p.id}
        columns={columns}
        filters={filters}
        searchPlaceholder="Tìm theo tên dự án, chủ đầu tư hoặc khu vực…"
        searchValue={(p) => `${p.name} ${p.developer} ${p.district} ${p.city} ${p.scale}`}
        csvFilename="danh-sach-du-an.csv"
        toolbarExtra={
          <button
            type="button"
            onClick={() => openForm(createEmptyForm())}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            <Plus className="size-4" /> Thêm dự án mới
          </button>
        }
      />

      {/* Full 3D Project & GIS Studio Modal */}
      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-5"
          onClick={() => setForm(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-float transition-all",
              show3dPreview ? "max-w-6xl" : "max-w-4xl",
            )}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-strong">
                  Admin 3D Project &amp; GIS Studio
                </p>
                <h2 className="text-base font-bold sm:text-lg">
                  {form.id ? `Chỉnh sửa dự án: ${form.name}` : "Khởi tạo Dự án BĐS & Quần thể 3D mới"}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShow3dPreview((v) => !v)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition",
                    show3dPreview
                      ? "border-brand bg-brand text-white shadow-xs"
                      : "border-brand/40 bg-brand-soft/60 text-brand-strong hover:bg-brand hover:text-white",
                  )}
                >
                  {show3dPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {show3dPreview ? "Ẩn Xem trước 3D" : "Xem trước Toà tháp 3D"}
                </button>
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  aria-label="Đóng biểu mẫu"
                  className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="space-y-6 overflow-y-auto p-6">
              {/* Live 3D Tower Preview Drawer inside Modal */}
              {show3dPreview && (
                <div className="space-y-2 rounded-2xl border border-brand/35 bg-surface-2/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-strong">
                      <Box className="size-4" />
                      Mô phỏng trực tiếp Quần thể Toà tháp 3D ({form.name || "Dự án mới"})
                    </span>
                    <span className="text-[11px] text-muted">
                      Thay đổi tên tháp / số tầng bên dưới để cập nhật mô hình 3D tức thì
                    </span>
                  </div>
                  <Tower3DExplorer
                    key={`admin-tower-preview-${form.customTowers.map((t) => `${t.name}-${t.floors}`).join("_")}`}
                    projectSlug={form.slug || slugify(form.name || "du-an-moi")}
                    projectName={form.name || "Dự án BĐS mới"}
                    developer={form.developer || "Chủ đầu tư"}
                    priceFromPerM2={
                      Math.max(1, Number(form.priceMillionPerM2) || 85) * 1_000_000
                    }
                    citySlug={form.citySlug}
                    city={selectedCity.name}
                    district={selectedDistrict.name}
                    scale={form.scale || "Tổ hợp căn hộ & thương mại"}
                    projectImages={form.images}
                    customTowers={form.customTowers.length > 0 ? form.customTowers : undefined}
                  />
                </div>
              )}

              {/* PHẦN 1: THÔNG TIN CƠ BẢN & TIẾN ĐỘ */}
              <section className="space-y-3.5">
                <h3 className="text-sm font-bold text-foreground">
                  1. Thông tin Dự án, Chủ đầu tư &amp; Tiến độ
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-muted">Tên dự án *</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="VD: The Global City Thủ Đức"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Chủ đầu tư *</label>
                    <input
                      required
                      value={form.developer}
                      onChange={(e) => setForm({ ...form, developer: e.target.value })}
                      placeholder="VD: Masterise Homes"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">
                      Đơn giá từ (triệu/m²) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.priceMillionPerM2}
                      onChange={(e) => setForm({ ...form, priceMillionPerM2: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Trạng thái</label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value as ProjectStatus })
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    >
                      <option value="da-ban-giao">Đã bàn giao</option>
                      <option value="dang-ban-giao">Đang bàn giao</option>
                      <option value="sap-mo-ban">Sắp mở bán</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">
                      Tiến độ / Bàn giao
                    </label>
                    <input
                      value={form.handover}
                      onChange={(e) => setForm({ ...form, handover: e.target.value })}
                      placeholder="VD: Đã bàn giao · Sổ hồng"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-muted">Quy mô dự án</label>
                    <input
                      value={form.scale}
                      onChange={(e) => setForm({ ...form, scale: e.target.value })}
                      placeholder="VD: 8 ha · 2 toà tháp cao 28–36 tầng"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Thành phố</label>
                    <select
                      value={form.citySlug}
                      onChange={(e) => {
                        const nextCity = CITIES.find((c) => c.slug === e.target.value) ?? CITIES[0];
                        const nextDist = nextCity.districts[0].slug;
                        const center = resolveCenter(nextCity.slug, nextDist);
                        setForm({
                          ...form,
                          citySlug: nextCity.slug,
                          districtSlug: nextDist,
                          lat: String(center.lat),
                          lng: String(center.lng),
                        });
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    >
                      {CITIES.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Khu vực</label>
                    <select
                      value={form.districtSlug}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        const center = resolveCenter(form.citySlug, nextDist);
                        setForm({
                          ...form,
                          districtSlug: nextDist,
                          lat: String(center.lat),
                          lng: String(center.lng),
                        });
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    >
                      {selectedCity.districts.map((d) => (
                        <option key={d.slug} value={d.slug}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Phường / Xã</label>
                    <input
                      value={form.ward}
                      onChange={(e) => setForm({ ...form, ward: e.target.value })}
                      placeholder="VD: Phường An Khánh"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-muted">Địa chỉ</label>
                    <input
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Số đường, đại lộ…"
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                      suppressHydrationWarning
                    />
                  </div>
                </div>
              </section>

              {/* PHẦN 2: CẤU HÌNH TOÀ THÁP 3D (CUSTOM TOWERS) */}
              <section className="space-y-3 rounded-2xl border border-brand/30 bg-brand-soft/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <Building2 className="size-4 text-brand" />
                      2. Cấu hình Quần thể Toà tháp 3D (1–4 toà tháp)
                    </h3>
                    <p className="text-xs text-muted">
                      Tuỳ chỉnh tên từng toà tháp và chiều cao tầng — tự động dựng khối kiến trúc 3D trên trang dự án
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={form.customTowers.length >= 4}
                      onClick={addTower}
                      className="inline-flex h-8 items-center gap-1 rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
                    >
                      <Plus className="size-3.5" /> Thêm toà tháp ({form.customTowers.length}/4)
                    </button>
                  </div>
                </div>

                {form.customTowers.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-surface px-3.5 py-2.5 text-xs text-muted">
                    Đang sử dụng khối kiến trúc 3D mặc định của dự án. Bấm{" "}
                    <strong className="text-foreground">+ Thêm toà tháp</strong> để thiết kế cụm toà tháp 3D tuỳ chỉnh riêng.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {form.customTowers.map((tower, idx) => (
                      <div
                        key={idx}
                        className="flex items-end gap-2 rounded-xl border border-border bg-surface p-3"
                      >
                        <div className="flex-1">
                          <label className="block text-[11px] font-semibold text-muted">
                            Tên toà tháp #{idx + 1}
                          </label>
                          <input
                            value={tower.name}
                            onChange={(e) => updateTower(idx, { name: e.target.value })}
                            placeholder={`Tháp ${String.fromCharCode(65 + idx)}`}
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-semibold"
                            suppressHydrationWarning
                          />
                        </div>
                        <div className="w-24">
                          <label className="block text-[11px] font-semibold text-muted">
                            Số tầng
                          </label>
                          <input
                            type="number"
                            min={3}
                            max={85}
                            value={tower.floors}
                            onChange={(e) =>
                              updateTower(idx, {
                                floors: Math.max(3, Math.min(85, Number(e.target.value) || 20)),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-bold tabular-nums"
                            suppressHydrationWarning
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTower(idx)}
                          title="Xoá toà tháp"
                          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-danger hover:bg-danger/10"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* PHẦN 3: TOẠ ĐỘ VỆ TINH GIS & RANH KHU ĐẤT */}
              <section className="space-y-3 rounded-2xl border border-border bg-surface-2/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <Compass className="size-4 text-brand" />
                      3. Định vị Vệ tinh GIS &amp; Khu đất Dự án
                    </h3>
                    <p className="text-xs text-muted">
                      Căn chỉnh vị trí vệ tinh, góc xoay trục đường và kích thước khu đất trên bản đồ 3D
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const center = resolveCenter(form.citySlug, form.districtSlug);
                      setForm({
                        ...form,
                        lat: String(center.lat),
                        lng: String(center.lng),
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold hover:border-brand/50"
                  >
                    <RotateCcw className="size-3" /> Đặt lại tâm khu vực
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-xs font-semibold text-muted">Vĩ độ (Lat)</label>
                    <input
                      type="number"
                      step="0.0001"
                      min={-90}
                      max={90}
                      value={form.lat}
                      onChange={(e) => setForm({ ...form, lat: e.target.value })}
                      className="mt-1 h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs"
                      suppressHydrationWarning
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted">Kinh độ (Lng)</label>
                    <input
                      type="number"
                      step="0.0001"
                      min={-180}
                      max={180}
                      value={form.lng}
                      onChange={(e) => setForm({ ...form, lng: e.target.value })}
                      className="mt-1 h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs"
                      suppressHydrationWarning
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted">
                      Rộng khu đất (m)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      step="1"
                      value={form.lotWidthM}
                      onChange={(e) => setForm({ ...form, lotWidthM: e.target.value })}
                      className="mt-1 h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs"
                      suppressHydrationWarning
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted">
                      Sâu khu đất (m)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      step="1"
                      value={form.lotDepthM}
                      onChange={(e) => setForm({ ...form, lotDepthM: e.target.value })}
                      className="mt-1 h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs"
                      suppressHydrationWarning
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted">
                      Góc xoay mặt tiền dự án theo trục đường (°)
                    </span>
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 font-mono font-bold text-brand-strong">
                      {form.bearingDeg > 0 ? `+${form.bearingDeg}°` : `${form.bearingDeg}°`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-90}
                    max={90}
                    step={1}
                    value={form.bearingDeg}
                    onChange={(e) => setForm({ ...form, bearingDeg: Number(e.target.value) })}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-brand"
                    suppressHydrationWarning
                  />
                </div>
              </section>

              {/* PHẦN 4: BỘ ẢNH DỰ ÁN (COVER + MASTERPLAN + AMENITY), VIDEO & TOUR 360° */}
              <section className="space-y-3.5 rounded-2xl border border-border bg-surface-2/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      4. Bộ ảnh Dự án (WebP), Tour 360° &amp; Video Phối cảnh
                    </h3>
                    <p className="text-xs text-muted">
                      Ảnh 1: Bìa dự án · Ảnh 2: Quy hoạch (Masterplan) · Ảnh 3: Tiện ích (Amenity)
                    </p>
                  </div>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addPresetImage(e.target.value);
                    }}
                    className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-semibold"
                    suppressHydrationWarning
                  >
                    <option value="">+ Chọn nhanh ảnh mẫu có sẵn…</option>
                    {COVER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface px-4 py-4 text-xs text-muted transition hover:border-brand",
                    uploading && "pointer-events-none opacity-70",
                  )}
                >
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin text-brand" />
                  ) : (
                    <ImagePlus className="size-4 text-brand" />
                  )}
                  <span className="font-semibold text-foreground">
                    {uploading
                      ? "Đang nén WebP & tải lên…"
                      : "Tải ảnh dự án thực tế lên (/api/upload WebP)"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    multiple
                    disabled={uploading}
                    className="sr-only"
                    suppressHydrationWarning
                    onChange={(e) => {
                      void handleUploadImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>

                {uploadError && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    {uploadError}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {form.images.map((url, idx) => {
                    const roleLabel =
                      idx === 0
                        ? "1 · Ảnh bìa"
                        : idx === 1
                          ? "2 · Masterplan"
                          : idx === 2
                            ? "3 · Tiện ích"
                            : `Ảnh #${idx + 1}`;
                    return (
                      <div
                        key={`${url}-${idx}`}
                        className={cn(
                          "group relative aspect-[4/3] overflow-hidden rounded-xl border",
                          idx === 0 ? "border-brand ring-2 ring-brand/30" : "border-border",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={roleLabel} className="h-full w-full object-cover" />
                        <span
                          className={cn(
                            "absolute bottom-1.5 left-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold",
                            idx === 0
                              ? "bg-brand text-white"
                              : "bg-black/75 text-white",
                          )}
                        >
                          {roleLabel}
                        </span>
                        {idx !== 0 && (
                          <button
                            type="button"
                            onClick={() => setCoverImage(url)}
                            title="Đặt làm ảnh bìa"
                            className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-brand"
                          >
                            <Star className="size-2.5" /> Đặt bìa
                          </button>
                        )}
                        {form.images.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeProjectImage(url)}
                            aria-label={`Xoá ${roleLabel}`}
                            className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/75 text-white hover:bg-danger"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                      <Video className="size-3.5 text-brand" /> Video Walkthrough URL (MP4)
                    </label>
                    <input
                      value={form.videoUrl}
                      onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                      placeholder="VD: /videos/tour-metropole.mp4"
                      className="mt-1 h-9 w-full rounded-xl border border-border bg-surface px-3 text-xs"
                      suppressHydrationWarning
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2 sm:mt-5">
                    <input
                      type="checkbox"
                      checked={form.enable360Tour}
                      onChange={(e) => setForm({ ...form, enable360Tour: e.target.checked })}
                      className="size-4 accent-brand"
                      suppressHydrationWarning
                    />
                    <span className="text-xs font-semibold text-foreground">
                      Kích hoạt Tour 360° WebGL cho các phân khu dự án
                    </span>
                  </label>
                </div>
              </section>

              {/* PHẦN 5: ĐIỂM NỔI BẬT & MÔ TẢ */}
              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-muted">
                    Điểm nổi bật (mỗi dòng 1 ý)
                  </label>
                  <textarea
                    rows={3}
                    value={form.highlightsText}
                    onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-surface p-3 text-xs"
                    suppressHydrationWarning
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted">Mô tả tổng quan</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-surface p-3 text-xs"
                    suppressHydrationWarning
                  />
                </div>
              </section>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end gap-2 border-t border-border bg-surface-2/40 px-6 py-4">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="h-9 rounded-xl border border-border bg-surface px-4 text-xs font-semibold hover:bg-surface-2"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isPending || uploading}
                className="h-9 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
              >
                {isPending ? "Đang lưu…" : form.id ? "Cập nhật dự án" : "Tạo dự án"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
