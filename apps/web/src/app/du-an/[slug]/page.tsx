import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, Calendar, CheckCircle2, ChevronRight, Layers, MapPin } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { Gallery } from "@/components/listing/gallery";
import { ListingMap } from "@/components/map/listing-map";
import { ProjectUnitMatrix } from "@/components/project/unit-matrix";
import { ProjectPropertySetShowcase, Tower3DExplorer } from "@/components/three/tower-3d-explorer";
import { ARCHETYPE_PANORAMAS, IMAGES, PANORAMA_ATLAS, VIDEO_TOURS } from "@/lib/data/images";
import { resolveProjectArchitecture } from "@/lib/data/project-architecture";
import { PROJECT_STATUS_LABEL } from "@/lib/data/projects";
import { getProjectUnitSets, type PropertyImageSet } from "@/lib/data/property-sets";
import { formatPrice } from "@/lib/format";
import { generateProjectUnits, getProjectMilestones } from "@/lib/project-units";
import { getAllProjectSlugs, getListingsByProject, getProjectBySlug } from "@/lib/queries";
import type { Project, TourScene } from "@/lib/types";

export async function generateStaticParams() {
  const slugs = await getAllProjectSlugs();
  if (slugs.length === 0) return [{ slug: "__placeholder__" }];
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/du-an/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return { title: "Không tìm thấy dự án" };
  const title = `${project.name} – Chủ đầu tư ${project.developer}`;
  return {
    title,
    description: project.description.slice(0, 155),
    alternates: { canonical: `/du-an/${project.slug}` },
    openGraph: { title, description: project.description, images: [project.coverImage] },
  };
}

export default function ProjectPage({ params }: PageProps<"/du-an/[slug]">) {
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}

function ProjectSkeleton() {
  return (
    <div className="container-page py-6" aria-busy="true" aria-label="Đang tải thông tin dự án">
      <div className="mb-4 h-5 w-64 animate-pulse rounded-full bg-surface-2" />
      <div className="h-[320px] animate-pulse rounded-[var(--radius-card)] bg-surface-2 sm:h-[460px]" />
      <div className="mt-8 h-48 animate-pulse rounded-[var(--radius-card)] bg-surface-2" />
    </div>
  );
}

function buildFallbackTourScenes(
  panoSrc: string,
  projectName: string,
  unitTitle: string,
  gallery: string[],
): TourScene[] {
  const s1 = gallery[0] ?? IMAGES.aptLiving;
  const s2 = gallery[1] ?? IMAGES.aptKitchen;
  const s3 = gallery[2] ?? IMAGES.aptBedroom;
  const labels = [
    `Toàn cảnh 360° Tầm nhìn – ${projectName}`,
    `Không gian Phòng khách & Ban công – ${unitTitle}`,
    `Khu Bếp đảo & Bàn ăn hoàn thiện – ${unitTitle}`,
    `Phòng ngủ Master kính tràn – ${unitTitle}`,
  ] as const;

  return [
    {
      roomId: "panorama",
      label: labels[0],
      src: panoSrc,
      hint: `Tầm nhìn 360° khoáng đạt từ ${unitTitle} tại ${projectName}`,
      hotspots: [
        { targetIndex: 1, label: `→ Đi tới: ${labels[1]}`, yaw: 36, pitch: -8 },
        { targetIndex: 3, label: `← Quay lại: ${labels[3]}`, yaw: -138, pitch: -6 },
        { targetIndex: 2, label: `↗ Mở lối: ${labels[2]}`, yaw: -46, pitch: -7 },
      ],
    },
    {
      roomId: "living",
      label: labels[1],
      src: s1,
      hint: "Không gian tiếp khách liên thông ban công đón sáng tự nhiên",
      hotspots: [
        { targetIndex: 2, label: `→ Đi tới: ${labels[2]}`, yaw: 36, pitch: -8 },
        { targetIndex: 0, label: `← Quay lại: ${labels[0]}`, yaw: -138, pitch: -6 },
        { targetIndex: 3, label: `↗ Mở lối: ${labels[3]}`, yaw: -46, pitch: -7 },
      ],
    },
    {
      roomId: "kitchen",
      label: labels[2],
      src: s2,
      hint: "Hệ tủ bếp kịch trần đồng bộ bàn ăn và thiết bị âm tủ hiện đại",
      hotspots: [
        { targetIndex: 3, label: `→ Đi tới: ${labels[3]}`, yaw: 36, pitch: -8 },
        { targetIndex: 1, label: `← Quay lại: ${labels[1]}`, yaw: -138, pitch: -6 },
      ],
    },
    {
      roomId: "master",
      label: labels[3],
      src: s3,
      hint: "Phòng ngủ chính khép kín sàn gỗ ấm áp và kính cách âm 2 lớp",
      hotspots: [
        { targetIndex: 0, label: `→ Đi tới: ${labels[0]}`, yaw: 36, pitch: -8 },
        { targetIndex: 2, label: `← Quay lại: ${labels[2]}`, yaw: -138, pitch: -6 },
      ],
    },
  ];
}

function buildFallbackProjectUnitSets(project: Project): PropertyImageSet[] {
  const codePrefix =
    project.slug
      .split("-")
      .filter(Boolean)
      .slice(0, 3)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PRJ";

  const baseImages = Array.from(
    new Set([project.coverImage, ...(project.images ?? [])].filter((src) => Boolean(src && src.trim()))),
  );
  const interiorPool = [
    IMAGES.aptLiving,
    IMAGES.aptKitchen,
    IMAGES.aptBedroom,
    IMAGES.panoramaLiving,
  ];

  const makeGallery = (shift: number): string[] => {
    const rotatedBase =
      baseImages.length > 1
        ? baseImages.map((_, i) => baseImages[(i + shift) % baseImages.length])
        : [...baseImages];
    const combined = [...rotatedBase];
    for (const fallbackImg of interiorPool) {
      if (combined.length >= 4) break;
      if (!combined.includes(fallbackImg)) {
        combined.push(fallbackImg);
      }
    }
    return combined.slice(0, 4);
  };

  const basePricePerM2 = project.priceFromPerM2 > 0 ? project.priceFromPerM2 : 85_000_000;
  const estPriceLabel = (areaM2: number, premium = 1) =>
    `Từ ${formatPrice(Math.round((basePricePerM2 * areaM2 * premium) / 10_000_000) * 10_000_000)}`;

  const fallbackVideo =
    project.videoUrl ||
    (project.citySlug === "da-nang"
      ? VIDEO_TOURS.tourBeach
      : project.citySlug === "ha-noi"
        ? VIDEO_TOURS.tourTayho
        : VIDEO_TOURS.tourMetropole);

  const fallbackPano =
    project.citySlug === "da-nang"
      ? PANORAMA_ATLAS.beach
      : project.citySlug === "ha-noi"
        ? ARCHETYPE_PANORAMAS.nordic
        : PANORAMA_ATLAS.metropole;

  const customScenes =
    project.tourScenes && project.tourScenes.length > 0 ? project.tourScenes : null;

  const gallery1 = makeGallery(0);
  const gallery2 = makeGallery(1);
  const gallery3 = makeGallery(2);

  return [
    {
      id: `set-${project.slug}-1br`,
      projectSlug: project.slug,
      unitCode: `${codePrefix}-1BR`,
      name: `Căn hộ 1PN Luxury – ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 56,
      priceFromLabel: estPriceLabel(56, 1),
      designStyle: "Contemporary Light Oak & Warm Stone",
      lightingMood: `Nắng sớm thoáng đãng tại ${project.district}, ${project.city}`,
      materialSpecs: [
        "Sàn gỗ kỹ thuật chống ẩm cao cấp 15mm",
        "Bếp hoàn thiện mặt đá thạch anh & thiết bị âm tủ",
        "Kính hộp Low-E 2 lớp cách âm, cản nhiệt UV",
        "Khoá thông minh đa phương thức & intercom hình ảnh",
      ],
      images: gallery1,
      videoUrl: fallbackVideo,
      tourScenes: customScenes ?? buildFallbackTourScenes(fallbackPano, project.name, "Căn 1PN 56m²", gallery1),
    },
    {
      id: `set-${project.slug}-2br`,
      projectSlug: project.slug,
      unitCode: `${codePrefix}-2BR-CORNER`,
      name: `Căn hộ 2PN Góc Panorama – ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 92,
      priceFromLabel: estPriceLabel(92, 1.03),
      designStyle: "Modern Italian Travertine & Walnut",
      lightingMood: `Hoàng hôn rực rỡ nhìn toàn cảnh ${project.district}`,
      materialSpecs: [
        "Thiết kế căn góc 2 mặt thoáng đón gió tự nhiên",
        "Đảo bếp đá Marble kết nối liền mạch bàn ăn 6 ghế",
        "Phòng ngủ Master tích hợp hệ tủ kính & WC khép kín",
        "Điều hoà âm trần ống gió & lọc khí tươi tiêu chuẩn cao cấp",
      ],
      images: gallery2,
      videoUrl: fallbackVideo,
      tourScenes:
        customScenes ?? buildFallbackTourScenes(fallbackPano, project.name, "Căn 2PN Góc 92m²", gallery2),
    },
    {
      id: `set-${project.slug}-3br`,
      projectSlug: project.slug,
      unitCode: `${codePrefix}-3BR-SKY`,
      name: `Căn hộ 3PN Sky Residence – ${project.name}`,
      propertyType: "can-ho",
      bedrooms: 3,
      bathrooms: 2,
      typicalAreaM2: 128,
      priceFromLabel: estPriceLabel(128, 1.08),
      designStyle: "Bespoke Executive Marble & Brushed Bronze",
      lightingMood: `Tầm nhìn Panorama tầng cao tại ${project.city}`,
      materialSpecs: [
        "Phòng khách rộng mở nối liền ban công kính dài hơn 6m",
        "Bếp ướt & logia giặt phơi tách biệt kín đáo",
        "Phòng tắm Master ốp đá tự nhiên kèm bồn tắm độc lập",
        `Tiêu chuẩn bàn giao đặc quyền phát triển bởi ${project.developer}`,
      ],
      images: gallery3,
      videoUrl: fallbackVideo,
      tourScenes:
        customScenes ?? buildFallbackTourScenes(fallbackPano, project.name, "Căn 3PN Panorama 128m²", gallery3),
    },
  ];
}

async function ProjectDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const listings = await getListingsByProject(project.slug);
  const curatedUnitSets = getProjectUnitSets(project.slug);
  const unitSets =
    curatedUnitSets.length > 0 ? curatedUnitSets : buildFallbackProjectUnitSets(project);
  const arch = resolveProjectArchitecture(project);
  const { towers, floors, floorsByTower, units } = generateProjectUnits(project);
  const milestones = getProjectMilestones(project.status, project.handover);
  const projectLinkedZones = project.images.map((img, idx) => ({
    id: `zone-${idx}`,
    label:
      idx === 0
        ? "Phối cảnh tổng thể"
        : idx === 1
          ? "Quy hoạch & Cảnh quan"
          : idx === 2
            ? "Tiện ích nội khu"
            : "Kiến trúc mặt dựng",
    image: img,
    connectedTo: project.images.length > 1 ? [`zone-${(idx + 1) % project.images.length}`] : [],
    caption:
      idx === 0
        ? `Kiến trúc mặt dựng đặc trưng của ${project.name} phát triển bởi ${project.developer}.`
        : idx === 1
          ? `Tổ chức không gian cảnh quan, khối đế thương mại và các tháp căn hộ tại ${project.district}.`
          : `Hệ tiện ích đặc quyền dành riêng cho cư dân ${project.name}.`,
  }));

  return (
    <div className="container-page py-6">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Trang chủ</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/du-an" className="hover:text-foreground">Dự án</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-foreground">{project.name}</span>
      </nav>

      <Gallery
        mode="project"
        images={project.images}
        title={project.name}
        videoUrl={project.videoUrl}
        tourScenes={project.tourScenes}
        linkedRooms={projectLinkedZones}
        hero={
          <Image
            src={project.coverImage}
            alt={project.name}
            fill
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        }
      />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-brand-strong">
                Quy hoạch tổng thể dự án
              </span>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
                {PROJECT_STATUS_LABEL[project.status]}
              </span>
              <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">{project.developer}</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>
            <p className="flex items-start gap-1.5 text-muted">
              <MapPin className="mt-0.5 size-4 shrink-0" />
              {project.address}, {project.ward}, {project.city} · Khu vực {project.district}
            </p>
          </header>

          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <Building2 className="size-3.5" /> Chủ đầu tư
              </dt>
              <dd className="mt-1 font-semibold">{project.developer}</dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <Calendar className="size-3.5" /> Bàn giao
              </dt>
              <dd className="mt-1 font-semibold">{project.handover}</dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <Layers className="size-3.5" /> Quy mô
              </dt>
              <dd className="mt-1 text-sm font-semibold">{project.scale}</dd>
            </div>
          </dl>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Tổng quan dự án</h2>
            <p className="leading-relaxed text-foreground/90">{project.description}</p>
          </section>

          <section>
            <h2 className="mb-4 text-lg font-semibold">Điểm nhấn nổi bật</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {project.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2.5 rounded-2xl border border-border bg-surface p-4 text-sm">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </section>

          <Tower3DExplorer
            projectSlug={project.slug}
            projectName={project.name}
            developer={project.developer}
            priceFromPerM2={project.priceFromPerM2}
            citySlug={project.citySlug}
            city={project.city}
            district={project.district}
            scale={project.scale}
            lat={project.lat}
            lng={project.lng}
            bearingDeg={project.bearingDeg}
            lotWidthM={project.lotWidthM}
            lotDepthM={project.lotDepthM}
            projectImages={project.images}
            unitSets={unitSets}
            unitMatrixAnchorId="bang-hang-du-an"
            customTowers={project.customTowers}
          />

          {unitSets.length > 0 && (
            <ProjectPropertySetShowcase
              projectName={project.name}
              unitSets={unitSets}
              unitMatrixAnchorId="bang-hang-du-an"
            />
          )}

          <ProjectUnitMatrix
            projectName={project.name}
            projectSlug={project.slug}
            towers={towers}
            floors={floors}
            floorsByTower={floorsByTower}
            units={units}
            sectionId="bang-hang-du-an"
          />

          {/* Tiến độ xây dựng & pháp lý */}
          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card">
            <h2 className="mb-4 text-lg font-semibold">Tiến độ pháp lý &amp; Xây dựng</h2>
            <ol className="space-y-3">
              {milestones.map((m, idx) => (
                <li key={m.phase} className="flex items-start gap-3 text-sm">
                  <span
                    className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      m.done
                        ? "bg-brand text-white"
                        : m.current
                          ? "border-2 border-brand bg-brand-soft text-brand-strong"
                          : "bg-surface-2 text-muted"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1">
                    <p className="font-semibold">{m.phase}</p>
                    <p className="text-xs text-muted">{m.date}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2 className="mb-4 text-lg font-semibold">Vị trí dự án &amp; Sa bàn 3D</h2>
            <ListingMap
              points={[
                {
                  id: project.id,
                  lat: project.lat,
                  lng: project.lng,
                  label: `Từ ${formatPrice(project.priceFromPerM2)}/m²`,
                  vip: true,
                  title: project.name,
                  subtitle: `${project.district}, ${project.city}`,
                  image: project.coverImage,
                  href: `/du-an/${project.slug}`,
                  propertyType: "can-ho",
                  floors: Math.max(...arch.towers.map((t) => t.floors), ...floors, 6),
                  area: 96,
                  projectName: project.name,
                  projectSlug: project.slug,
                  districtSlug: project.districtSlug,
                  bearingDeg: project.bearingDeg,
                  lotWidthM: project.lotWidthM,
                  lotDepthM: project.lotDepthM,
                  customTowers: project.customTowers,
                },
              ]}
              activeId={project.id}
              zoom={15.6}
              interactive={false}
              className="h-80 rounded-[var(--radius-card)] border border-border"
            />
          </section>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-card space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Mặt bằng giá chuyển nhượng</p>
            <p className="text-3xl font-bold text-brand-strong">Từ {formatPrice(project.priceFromPerM2)}/m²</p>
            <p className="text-sm text-muted">
              Hiện có <strong className="text-foreground">{listings.length}</strong> tin đăng mua bán &amp; cho thuê đã xác thực thuộc {project.name}.
            </p>
            <Link
              href={`/tim-kiem?city=${project.citySlug}&district=${project.districtSlug}`}
              className="flex h-11 w-full items-center justify-center rounded-full bg-brand text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              Xem toàn bộ nhà đất {project.district}
            </Link>
          </div>
        </aside>
      </div>

      {listings.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">Tin đăng tại {project.name}</h2>
          <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} compact className="h-full" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
