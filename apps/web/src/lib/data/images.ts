import type { TourHotspotLink, TourScene } from "../types";

/**
 * Bộ sưu tập tài nguyên kiến trúc AnCư (2026–2027):
 * - `/images/units/<id>/01..03.jpg`: 69 ảnh kiến trúc gốc riêng biệt, đồng nhất không gian cho 23 bất động sản (0% tái sử dụng/cắt ghép)
 * - `/images/projects/<slug>/*-2027.jpg`: 15 ảnh phối cảnh, cảnh quan & tiện ích riêng cho 5 dự án tâm điểm
 * - `/images/panoramas/<suite>/pano-*.jpg`: 24 ảnh 360° equirectangular 2:1 liền mạch (2048×1024) gồm 9 bộ dự án/flagship, 3 archetype dự phòng & 12 bộ riêng từng căn (0% dùng chung giữa các căn)
 * - `/images/listings/*.jpg`: 34 hằng số nền tảng giữ tương thích ngược cho Cẩm nang, OG & tin đăng mới
 * - `/videos/*.mp4`: 16 phim hành trình kiến trúc H.264 30fps faststart (8 bộ dự án/flagship + 8 bộ riêng từng căn)
 */
const EXT = ".jpg";

const PRJ_ROLE_FILENAME: Record<"cover" | "masterplan" | "amenity", string> = {
  cover: "cover-2027",
  masterplan: "promenade-2027",
  amenity: "amenity-2027",
};

const img = (name: string) => `/images/listings/${name}${EXT}`;
const vid = (name: string) => `/videos/${name}.mp4`;
const prjImg = (slug: string, role: "cover" | "masterplan" | "amenity") =>
  `/images/projects/${slug}/${PRJ_ROLE_FILENAME[role]}${EXT}`;
const panoImg = (
  suite: string,
  kind: "penthouse" | "villa" | "beach" | "office" | "nordic" | "townhouse",
) => `/images/panoramas/${suite}/pano-${kind}${EXT}`;

export const IMAGES = {
  // Bộ nền tảng & không gian chung cao cấp (34 tệp chuẩn)
  heroSkyline: img("hero-skyline"),
  aptLiving: img("apt-living"),
  aptBedroom: img("apt-bedroom"),
  aptKitchen: img("apt-kitchen"),
  aptTower: img("apt-tower"),
  emptyRoom: img("empty-room"),
  bathroom: img("bathroom"),
  penthouseTerrace: img("penthouse-terrace"),
  panoramaLiving: img("panorama-living"),
  hanoiIndochine: img("hanoi-indochine"),
  townhouse: img("townhouse"),
  villaPool: img("villa-pool"),
  villaLiving: img("villa-living"),
  landPlot: img("land-plot"),
  office: img("office"),
  beachCondo: img("beach-condo"),

  // Project 1 – The Metropole Thủ Thiêm (TP.HCM)
  metropoleExterior: img("metropole-exterior"),
  metropoleLiving: img("metropole-living"),
  metropolePool: img("metropole-pool"),

  // Project 2 – Vinhomes Central Park (TP.HCM)
  vinhomesSkyline: img("vinhomes-skyline"),
  vinhomesPark: img("vinhomes-park"),
  vinhomesBedroom: img("vinhomes-bedroom"),

  // Project 3 – Masteri Thảo Điền (TP.HCM)
  masteriMetro: img("masteri-metro"),
  masteriLiving: img("masteri-living"),

  // Project 4 – Hà Nội Ven Hồ Tây / Indochine / Cầu Giấy
  tayhoVillaExt: img("tayho-villa-ext"),
  tayhoLiving: img("tayho-living"),
  caugiayTownhouse: img("caugiay-townhouse"),

  // Project 5 – Đà Nẵng Biển Mỹ Khê & Sông Hàn / Ngũ Hành Sơn
  mykheTower: img("mykhe-tower"),
  mykheBalcony: img("mykhe-balcony"),
  danangVilla: img("danang-villa"),

  // Phân khu đặc trưng & Panorama 360° Equirectangular (2:1 seamless)
  phumyhungPark: img("phumyhung-park"),
  panoPenthouse: img("pano-penthouse"),
  panoVilla: img("pano-villa"),
  panoBeach: img("pano-beach"),
} as const;

export const VIDEO_TOURS = {
  heroSaigon: vid("hero-saigon"),
  tourMetropole: vid("tour-metropole"),
  tourVinhomes: vid("tour-vinhomes"),
  tourPenthouse: vid("tour-penthouse"),
  tourVilla: vid("tour-villa"),
  tourBeach: vid("tour-beach"),
  tourMasteri: vid("tour-masteri"),
  tourTayho: vid("tour-tayho"),
} as const;

/** 8 phim hành trình kiến trúc H.264 30fps faststart riêng biệt cho từng căn hộ/nhà phố/biệt thự/văn phòng/đất nền */
export const UNIT_VIDEO_TOURS = {
  "1003": vid("tour-unit-1003"),
  "1007": vid("tour-unit-1007"),
  "1011": vid("tour-unit-1011"),
  "1012": vid("tour-unit-1012"),
  "2002": vid("tour-unit-2002"),
  "3002": vid("tour-unit-3002"),
  "3003": vid("tour-unit-3003"),
  "3004": vid("tour-unit-3004"),
} as const;

/** Alias giữ tương thích ngược với các component/page hiện hữu */
export const VIDEOS = VIDEO_TOURS;

export const PANORAMA_ATLAS = {
  metropole: panoImg("metropole", "penthouse"),
  penthouse: panoImg("penthouse", "penthouse"),
  vinhomes: panoImg("vinhomes", "penthouse"),
  masteri: panoImg("masteri", "penthouse"),
  villa: panoImg("villa", "villa"),
  tayhoVilla: panoImg("tayho-villa", "villa"),
  tayhoCondo: panoImg("tayho-condo", "penthouse"),
  beach: panoImg("beach", "beach"),
  danangVilla: panoImg("danang-villa", "villa"),
} as const;

/** Bộ panorama 360° equirectangular 2:1 chuyên biệt theo loại hình kiến trúc (Văn phòng hạng A/B, Căn hộ Bắc Âu, Nhà phố thông tầng) */
export const ARCHETYPE_PANORAMAS = {
  office: panoImg("office", "office"),
  nordic: panoImg("nordic", "nordic"),
  townhouse: panoImg("townhouse", "townhouse"),
} as const;

const unitPanoImg = (id: string) => `/images/panoramas/unit-${id}/pano-unit-${id}${EXT}`;

/** 12 ảnh cầu 360° equirectangular 2:1 liền mạch (2048×1024) tạo riêng cho từng bất động sản độc lập */
export const UNIT_PANORAMAS = {
  "1003": unitPanoImg("1003"),
  "1006": unitPanoImg("1006"),
  "1007": unitPanoImg("1007"),
  "1009": unitPanoImg("1009"),
  "1010": unitPanoImg("1010"),
  "1012": unitPanoImg("1012"),
  "2003": unitPanoImg("2003"),
  "2004": unitPanoImg("2004"),
  "2005": unitPanoImg("2005"),
  "2006": unitPanoImg("2006"),
  "2007": unitPanoImg("2007"),
  "3004": unitPanoImg("3004"),
} as const;

/** 69 tệp ảnh AI gốc riêng biệt cho 23 căn hộ/nhà ở/văn phòng/đất nền (3 không gian đồng nhất mỗi căn) */
export function buildUnitImagePaths(id: string): [string, string, string] {
  if (id === "1011") {
    return [
      `/images/units/${id}/01-facade.jpg`,
      `/images/units/${id}/02-open-workspace.jpg`,
      `/images/units/${id}/03-boardroom.jpg`,
    ];
  }
  if (id === "3003") {
    return [
      `/images/units/${id}/01-riverfront-plot.jpg`,
      `/images/units/${id}/02-boulevard-access.jpg`,
      `/images/units/${id}/03-masterplan-axis.jpg`,
    ];
  }
  return [
    `/images/units/${id}/01-exterior.jpg`,
    `/images/units/${id}/02-living.jpg`,
    `/images/units/${id}/03-interior.jpg`,
  ];
}

export const UNIT_GALLERIES = {
  "1001": buildUnitImagePaths("1001"),
  "1002": buildUnitImagePaths("1002"),
  "1003": buildUnitImagePaths("1003"),
  "1004": buildUnitImagePaths("1004"),
  "1005": buildUnitImagePaths("1005"),
  "1006": buildUnitImagePaths("1006"),
  "1007": buildUnitImagePaths("1007"),
  "1008": buildUnitImagePaths("1008"),
  "1009": buildUnitImagePaths("1009"),
  "1010": buildUnitImagePaths("1010"),
  "1011": buildUnitImagePaths("1011"),
  "1012": buildUnitImagePaths("1012"),
  "2001": buildUnitImagePaths("2001"),
  "2002": buildUnitImagePaths("2002"),
  "2003": buildUnitImagePaths("2003"),
  "2004": buildUnitImagePaths("2004"),
  "2005": buildUnitImagePaths("2005"),
  "2006": buildUnitImagePaths("2006"),
  "2007": buildUnitImagePaths("2007"),
  "3001": buildUnitImagePaths("3001"),
  "3002": buildUnitImagePaths("3002"),
  "3003": buildUnitImagePaths("3003"),
  "3004": buildUnitImagePaths("3004"),
} as const;

const I = IMAGES;

function loopHotspots(
  nextIdx: number,
  nextLabel: string,
  prevIdx: number,
  prevLabel: string,
  altIdx?: number,
  altLabel?: string,
): TourHotspotLink[] {
  const links: TourHotspotLink[] = [
    { targetIndex: nextIdx, label: `→ ${nextLabel}`, yaw: 38, pitch: -8 },
    { targetIndex: prevIdx, label: `← ${prevLabel}`, yaw: -135, pitch: -6 },
  ];
  if (altIdx !== undefined && altLabel) {
    links.push({ targetIndex: altIdx, label: `↗ ${altLabel}`, yaw: -46, pitch: -7 });
  }
  return links;
}

/**
 * Các bộ cảnh 360° cho trình xem cầu WebGL (Three.js SphereGeometry) cấp dự án & phân khúc.
 * Cảnh đầu tiên của mỗi bộ là ảnh panorama equirectangular 2:1 liền mạch (2048×1024).
 */
export const PANORAMA_SCENES = {
  metropole: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Ban công sông Sài Gòn",
      src: PANORAMA_ATLAS.metropole,
      hint: "Không gian kính tràn 360° hướng sông Sài Gòn & cầu Ba Son",
      hotspots: loopHotspots(1, "Phối cảnh tháp Metropole", 3, "Hồ bơi vô cực Thủ Thiêm", 2, "Phố đi bộ ven sông"),
    },
    {
      roomId: "living",
      label: "Phối cảnh tháp Metropole & Cầu Ba Son",
      src: prjImg("the-metropole-thu-thiem", "cover"),
      hint: "Quần thể tháp hạng sang rực sáng bên cầu Ba Son & bờ Đông sông Sài Gòn",
      hotspots: loopHotspots(2, "Phố đi bộ ven sông", 0, "Ban công sông Sài Gòn", 3, "Hồ bơi vô cực Thủ Thiêm"),
    },
    {
      roomId: "kitchen",
      label: "Tuyến phố dạo bộ ven sông Thủ Thiêm",
      src: prjImg("the-metropole-thu-thiem", "masterplan"),
      hint: "Liên thông khối đế thương mại sang trọng & công viên dạo bộ dọc bờ sông",
      hotspots: loopHotspots(3, "Hồ bơi vô cực Thủ Thiêm", 1, "Phối cảnh tháp Metropole"),
    },
    {
      roomId: "bedroom",
      label: "Hồ bơi vô cực muối khoáng Thủ Thiêm",
      src: prjImg("the-metropole-thu-thiem", "amenity"),
      hint: "Tiện ích nghỉ dưỡng 5 sao nhìn trọn đường chân trời Quận 1 lúc hoàng hôn",
      hotspots: loopHotspots(0, "Ban công sông Sài Gòn", 2, "Phố đi bộ ven sông"),
    },
  ],
  vinhomes: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Tầm nhìn Landmark 81",
      src: PANORAMA_ATLAS.vinhomes,
      hint: "Góc nhìn toàn cảnh sông Sài Gòn & công viên ven sông 14 ha",
      hotspots: loopHotspots(1, "Quần thể Landmark 81", 3, "Bến du thuyền & Tiện ích", 2, "Công viên Central Park 14 ha"),
    },
    {
      roomId: "living",
      label: "Quần thể tháp Landmark 81 ven sông",
      src: prjImg("vinhomes-central-park", "cover"),
      hint: "Trực diện toà tháp biểu tượng & bến du thuyền Bình Thạnh",
      hotspots: loopHotspots(2, "Công viên Central Park 14 ha", 0, "Toàn cảnh 360° tầng cao"),
    },
    {
      roomId: "kitchen",
      label: "Đại công viên Central Park 14 ha",
      src: prjImg("vinhomes-central-park", "masterplan"),
      hint: "Mảng xanh nội đô lớn bậc nhất dọc hơn 1 km bờ sông Sài Gòn",
      hotspots: loopHotspots(3, "Hồ bơi & Bến du thuyền", 1, "Quần thể Landmark 81"),
    },
    {
      roomId: "bedroom",
      label: "Hồ bơi nội khu & Bến du thuyền",
      src: prjImg("vinhomes-central-park", "amenity"),
      hint: "Hệ sinh thái nghỉ dưỡng khép kín chuẩn 5 sao",
      hotspots: loopHotspots(0, "Toàn cảnh 360° tầng cao", 2, "Công viên Central Park 14 ha"),
    },
  ],
  masteri: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Kết nối Metro An Phú",
      src: PANORAMA_ATLAS.masteri,
      hint: "Không gian mở 360° kết nối cầu bộ hành ga Metro số 1 & Thảo Điền",
      hotspots: loopHotspots(1, "Mặt đứng tháp Masteri", 3, "Hồ bơi & Vườn nhiệt đới", 2, "Trục TOD Võ Nguyên Giáp"),
    },
    {
      roomId: "living",
      label: "Mặt đứng quần thể Masteri Thảo Điền",
      src: prjImg("masteri-thao-dien", "cover"),
      hint: "Kiến trúc hiện đại giữa mảng xanh hơn 60% diện tích toàn khu",
      hotspots: loopHotspots(2, "Trục TOD Võ Nguyên Giáp", 0, "Toàn cảnh 360° Metro An Phú"),
    },
    {
      roomId: "kitchen",
      label: "Trục TOD & Cầu bộ hành ga Metro",
      src: prjImg("masteri-thao-dien", "masterplan"),
      hint: "Kết nối trực tiếp TTTM Vincom Mega Mall & tuyến Metro số 1",
      hotspots: loopHotspots(3, "Hồ bơi & Vườn nhiệt đới", 1, "Mặt đứng quần thể Masteri"),
    },
    {
      roomId: "bedroom",
      label: "Hồ bơi nội khu & Công viên cảnh quan",
      src: prjImg("masteri-thao-dien", "amenity"),
      hint: "Không gian thư giãn riêng tư dành cho cư dân quốc tế",
      hotspots: loopHotspots(0, "Toàn cảnh 360° Metro An Phú", 2, "Trục TOD Võ Nguyên Giáp"),
    },
  ],
  penthouse: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Sky Penthouse Quận 1",
      src: PANORAMA_ATLAS.penthouse,
      hint: "Không gian 360° kính tràn thông tầng giữa lõi tài chính Quận 1",
      hotspots: loopHotspots(1, "Sân vườn & Hồ bơi trên không", 3, "Phòng ngủ Master", 2, "Phòng khách thông tầng"),
    },
    {
      roomId: "living",
      label: "Sân vườn & Hồ bơi trên không",
      src: UNIT_GALLERIES["1002"][0],
      hint: "Hồ bơi tràn bờ riêng & thềm đá travertine nhìn trọn sông Sài Gòn",
      hotspots: loopHotspots(2, "Phòng khách thông tầng", 0, "Toàn cảnh 360° Penthouse"),
    },
    {
      roomId: "kitchen",
      label: "Phòng khách thông tầng & Đèn chùm pha lê",
      src: UNIT_GALLERIES["1002"][1],
      hint: "Liên thông bàn ăn lớn & quầy bar đá tự nhiên chuẩn tiếp khách ngoại giao",
      hotspots: loopHotspots(3, "Phòng ngủ Master", 1, "Sân vườn trên không"),
    },
    {
      roomId: "bedroom",
      label: "Phòng ngủ Master hướng sông",
      src: UNIT_GALLERIES["1002"][2],
      hint: "Tầm nhìn toàn cảnh thành phố lên đèn từ tầng thượng",
      hotspots: loopHotspots(0, "Toàn cảnh 360° Penthouse", 2, "Phòng khách thông tầng"),
    },
  ],
  villa: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Đại sảnh biệt thự ven sông",
      src: PANORAMA_ATLAS.villa,
      hint: "Kiến trúc nhiệt đới 360° mở trọn ra sân vườn, hồ bơi & bến du thuyền",
      hotspots: loopHotspots(1, "Hồ bơi & Bến du thuyền riêng", 3, "Phòng ngủ & Spa nghỉ dưỡng", 2, "Phòng khách thông tầng"),
    },
    {
      roomId: "living",
      label: "Hồ bơi vô cực & Bến du thuyền Thảo Điền",
      src: UNIT_GALLERIES["1004"][0],
      hint: "Hồ bơi tràn bờ nối thẳng hiên gỗ teak ven sông Sài Gòn",
      hotspots: loopHotspots(2, "Phòng khách thông tầng", 0, "Toàn cảnh 360° Đại sảnh"),
    },
    {
      roomId: "kitchen",
      label: "Phòng khách thông tầng gỗ Teak",
      src: UNIT_GALLERIES["1004"][1],
      hint: "Trần gỗ cao gấp đôi, hệ kính lùa mở toàn phần đón gió sông",
      hotspots: loopHotspots(3, "Phòng ngủ & Spa nghỉ dưỡng", 1, "Hồ bơi & Bến du thuyền"),
    },
    {
      roomId: "bedroom",
      label: "Không gian Master & Phòng tắm Spa",
      src: UNIT_GALLERIES["1004"][2],
      hint: "Bồn ngâm độc lập nhìn ra mảng xanh nhiệt đới khép kín",
      hotspots: loopHotspots(0, "Toàn cảnh 360° Đại sảnh", 2, "Phòng khách thông tầng"),
    },
  ],
  tayhoVilla: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Đại sảnh Đông Dương",
      src: PANORAMA_ATLAS.tayhoVilla,
      hint: "Không gian Indochine 360° giao hoà giữa gỗ óc chó & vườn hồ điều hoà",
      hotspots: loopHotspots(1, "Kiến trúc biệt thự Starlake", 3, "Tiện ích câu lạc bộ", 2, "Quy hoạch hồ điều hoà 4,5 ha"),
    },
    {
      roomId: "living",
      label: "Kiến trúc biệt thự Starlake Tây Hồ Tây",
      src: prjImg("starlake-tay-ho-tay", "cover"),
      hint: "Vườn nhiệt đới & cửa chớp gỗ hướng hồ thanh bình",
      hotspots: loopHotspots(2, "Quy hoạch hồ điều hoà 4,5 ha", 0, "Toàn cảnh 360° Đông Dương"),
    },
    {
      roomId: "kitchen",
      label: "Trục cảnh quan & Hồ điều hoà 4,5 ha",
      src: prjImg("starlake-tay-ho-tay", "masterplan"),
      hint: "Quy hoạch chuẩn Hàn Quốc kết nối khu ngoại giao đoàn & trung tâm R&D",
      hotspots: loopHotspots(3, "Không gian Clubhouse 5 sao", 1, "Kiến trúc biệt thự Starlake"),
    },
    {
      roomId: "bedroom",
      label: "Không gian Clubhouse & Nội khu Indochine",
      src: prjImg("starlake-tay-ho-tay", "amenity"),
      hint: "An ninh compound đa lớp dành riêng cho cộng đồng tinh hoa",
      hotspots: loopHotspots(0, "Toàn cảnh 360° Đông Dương", 2, "Quy hoạch hồ điều hoà 4,5 ha"),
    },
  ],
  beach: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Căn hộ trực diện biển Mỹ Khê",
      src: PANORAMA_ATLAS.beach,
      hint: "Không gian mở 360° nhìn thẳng bãi biển Mỹ Khê, sông Hàn & bán đảo Sơn Trà",
      hotspots: loopHotspots(1, "Tháp đôi Sun Cosmo", 3, "Ban công & Hồ bơi vô cực", 2, "Giao điểm cầu Trần Thị Lý"),
    },
    {
      roomId: "living",
      label: "Tháp biểu tượng Sun Cosmo Residence",
      src: prjImg("sun-cosmo-residence-da-nang", "cover"),
      hint: "Kiến trúc lấy cảm hứng nan chiếu Cẩm Nê kết hợp mặt kính hiện đại",
      hotspots: loopHotspots(2, "Giao điểm cầu Trần Thị Lý", 0, "Toàn cảnh 360° biển Mỹ Khê"),
    },
    {
      roomId: "kitchen",
      label: "Giao lộ ven sông Hàn & Biển Mỹ Khê",
      src: prjImg("sun-cosmo-residence-da-nang", "masterplan"),
      hint: "Tầm nhìn 3 trong 1 kết nối Hải Châu – Sơn Trà – Ngũ Hành Sơn",
      hotspots: loopHotspots(3, "Ban công & Hồ bơi vô cực", 1, "Tháp Sun Cosmo Residence"),
    },
    {
      roomId: "bedroom",
      label: "Ban công gỗ Teak & Hồ bơi chân mây",
      src: prjImg("sun-cosmo-residence-da-nang", "amenity"),
      hint: "Đón bình minh đại dương & pháo hoa quốc tế trên sông Hàn",
      hotspots: loopHotspots(0, "Toàn cảnh 360° biển Mỹ Khê", 2, "Giao lộ sông Hàn"),
    },
  ],
  danangVilla: [
    {
      roomId: "exterior",
      label: "Toàn cảnh 360° Biệt thự biển Ngũ Hành Sơn",
      src: PANORAMA_ATLAS.danangVilla,
      hint: "Không gian mở 360° kết nối hàng dừa nhiệt đới & hồ bơi riêng sát biển",
      hotspots: loopHotspots(1, "Hồ bơi hoàng hôn", 3, "Phòng ngủ Master đại dương", 2, "Phòng khách mở ra vườn"),
    },
    {
      roomId: "living",
      label: "Hồ bơi hoàng hôn Ngũ Hành Sơn",
      src: UNIT_GALLERIES["3002"][0],
      hint: "Biệt thự đá travertine & gỗ nhiệt đới cách biển Non Nước 200m",
      hotspots: loopHotspots(2, "Phòng khách mở ra vườn", 0, "Toàn cảnh 360° Biệt thự biển"),
    },
    {
      roomId: "kitchen",
      label: "Phòng khách & Bàn ăn mở ra hồ bơi",
      src: UNIT_GALLERIES["3002"][1],
      hint: "Hệ cửa kính lùa toàn chiều cao kết nối tiệc BBQ sân vườn",
      hotspots: loopHotspots(3, "Phòng ngủ Master đại dương", 1, "Hồ bơi hoàng hôn"),
    },
    {
      roomId: "bedroom",
      label: "Phòng ngủ Master chuẩn resort 5 sao",
      src: UNIT_GALLERIES["3002"][2],
      hint: "Vận hành khai thác lưu trú nghỉ dưỡng dòng tiền ổn định",
      hotspots: loopHotspots(0, "Toàn cảnh 360° Biệt thự biển", 2, "Phòng khách mở ra vườn"),
    },
  ],
} satisfies Record<string, TourScene[]>;

export interface ProjectMediaSuite {
  coverImage: string;
  images: string[];
  videoUrl: string;
  tourScenes: TourScene[];
}

/** 5 bộ tài nguyên dự án độc lập 100% (`/images/projects/<slug>/*`), không trùng lặp với ảnh từng căn */
export const PROJECT_MEDIA = {
  "the-metropole-thu-thiem": {
    coverImage: prjImg("the-metropole-thu-thiem", "cover"),
    images: [
      prjImg("the-metropole-thu-thiem", "cover"),
      prjImg("the-metropole-thu-thiem", "masterplan"),
      prjImg("the-metropole-thu-thiem", "amenity"),
    ],
    videoUrl: VIDEO_TOURS.tourMetropole,
    tourScenes: PANORAMA_SCENES.metropole,
  },
  "vinhomes-central-park": {
    coverImage: prjImg("vinhomes-central-park", "cover"),
    images: [
      prjImg("vinhomes-central-park", "cover"),
      prjImg("vinhomes-central-park", "masterplan"),
      prjImg("vinhomes-central-park", "amenity"),
    ],
    videoUrl: VIDEO_TOURS.tourVinhomes,
    tourScenes: PANORAMA_SCENES.vinhomes,
  },
  "masteri-thao-dien": {
    coverImage: prjImg("masteri-thao-dien", "cover"),
    images: [
      prjImg("masteri-thao-dien", "cover"),
      prjImg("masteri-thao-dien", "masterplan"),
      prjImg("masteri-thao-dien", "amenity"),
    ],
    videoUrl: VIDEO_TOURS.tourMasteri,
    tourScenes: PANORAMA_SCENES.masteri,
  },
  "starlake-tay-ho-tay": {
    coverImage: prjImg("starlake-tay-ho-tay", "cover"),
    images: [
      prjImg("starlake-tay-ho-tay", "cover"),
      prjImg("starlake-tay-ho-tay", "masterplan"),
      prjImg("starlake-tay-ho-tay", "amenity"),
    ],
    videoUrl: VIDEO_TOURS.tourTayho,
    tourScenes: PANORAMA_SCENES.tayhoVilla,
  },
  "sun-cosmo-residence-da-nang": {
    coverImage: prjImg("sun-cosmo-residence-da-nang", "cover"),
    images: [
      prjImg("sun-cosmo-residence-da-nang", "cover"),
      prjImg("sun-cosmo-residence-da-nang", "masterplan"),
      prjImg("sun-cosmo-residence-da-nang", "amenity"),
    ],
    videoUrl: VIDEO_TOURS.tourBeach,
    tourScenes: PANORAMA_SCENES.beach,
  },
} satisfies Record<string, ProjectMediaSuite>;

/**
 * Bộ ảnh mẫu mặc định theo loại BĐS (giữ tương thích ngược cho luồng đăng tin mới & quản trị).
 * Toàn bộ 23 bất động sản mẫu trong `listings.ts` sử dụng `UNIT_GALLERIES[id]` riêng biệt 100%.
 */
export const GALLERIES = {
  apartment: [
    [I.aptLiving, I.panoramaLiving, I.aptKitchen, I.aptBedroom, I.bathroom],
    [I.penthouseTerrace, I.panoramaLiving, I.heroSkyline, I.aptBedroom, I.bathroom],
    [I.aptBedroom, I.aptLiving, I.aptKitchen, I.bathroom, I.aptTower],
    [I.aptKitchen, I.panoramaLiving, I.aptBedroom, I.bathroom, I.aptTower],
    [I.aptTower, I.aptLiving, I.aptKitchen, I.aptBedroom, I.bathroom],
    [I.panoramaLiving, I.penthouseTerrace, I.aptKitchen, I.aptBedroom, I.bathroom],
  ],
  beach: [
    [I.mykheBalcony, I.mykheTower, I.beachCondo, I.aptBedroom, I.bathroom],
    [I.beachCondo, I.mykheTower, I.mykheBalcony, I.aptBedroom, I.bathroom],
  ],
  townhouse: [
    [I.townhouse, I.aptLiving, I.aptKitchen, I.aptBedroom, I.bathroom],
    [I.caugiayTownhouse, I.tayhoLiving, I.aptKitchen, I.bathroom, I.aptBedroom],
  ],
  villa: [
    [I.villaPool, I.villaLiving, I.aptBedroom, I.bathroom, I.aptKitchen],
    [I.tayhoVillaExt, I.tayhoLiving, I.hanoiIndochine, I.bathroom, I.aptBedroom],
    [I.danangVilla, I.villaLiving, I.mykheBalcony, I.bathroom, I.aptBedroom],
  ],
  land: [[I.landPlot, I.mykheTower, I.townhouse]],
  office: [[I.office, I.aptTower, I.panoramaLiving]],

  metropole: [...UNIT_GALLERIES["1001"]],
  penthouseQ1: [...UNIT_GALLERIES["1002"]],
  vinhomes: [...UNIT_GALLERIES["1008"]],
  masteri: [...UNIT_GALLERIES["1005"]],
  phumyhung: [...UNIT_GALLERIES["1006"]],
  thaoDienVilla: [...UNIT_GALLERIES["1004"]],
  tayhoVilla: [...UNIT_GALLERIES["2001"]],
  tayhoCondo: [...UNIT_GALLERIES["2002"]],
  caugiayTownhouse: [...UNIT_GALLERIES["2004"]],
  hanoiOldQuarter: [...UNIT_GALLERIES["2006"]],
  danangCondo: [...UNIT_GALLERIES["3001"]],
  danangRiverCondo: [...UNIT_GALLERIES["3004"]],
  danangVilla: [...UNIT_GALLERIES["3002"]],
};
