export type HeroChapter = {
  indexLabel: string;
  eyebrow: string;
  title: string;
  telemetry: string;
  src: string;
  kenBurns: "zoom-in" | "zoom-out";
  panX: number;
  panY: number;
};

export type HeroBrandFilmProps = {
  brandTitle: string;
  brandSubtitle: string;
  yearTag: string;
  signatureLine: string;
  showcaseBackdrop: string;
  chapters: HeroChapter[];
};

export type TourPlate = {
  src: string;
  caption: string;
  kenBurns: "zoom-in" | "zoom-out";
  panX: number;
  panY: number;
};

export type PropertyCinemaTourProps = {
  id: string;
  outputFile: string;
  category: string;
  title: string;
  location: string;
  priceLabel: string;
  specsLabel: string;
  plates: [TourPlate, TourPlate, TourPlate];
};

export const HERO_BRAND_FILM_PROPS: HeroBrandFilmProps = {
  brandTitle: "AN CƯ",
  brandSubtitle: "SPATIAL REALTY",
  yearTag: "BỘ SƯU TẬP KIẾN TRÚC · 2026–2027",
  signatureLine: "Crafted by NguyenVuHuy",
  showcaseBackdrop: "images/brand/ancu-crest-showcase.jpg",
  chapters: [
    {
      indexLabel: "01",
      eyebrow: "TÂM ĐIỂM TÀI CHÍNH VEN SÔNG",
      title: "Thủ Thiêm · TP. Hồ Chí Minh",
      telemetry: "Sông Sài Gòn · Cầu Ba Son · 2026–2027",
      src: "images/brand/hero-saigon-skyline-2027.jpg",
      kenBurns: "zoom-in",
      panX: -24,
      panY: -8,
    },
    {
      indexLabel: "02",
      eyebrow: "KHÔNG GIAN SỐNG ĐỘC BẢN",
      title: "Sky Penthouse & Tây Hồ Tây",
      telemetry: "TP.HCM · Hà Nội · Travertine & Gỗ Óc Chó",
      src: "images/brand/hero-interior-penthouse-2027.jpg",
      kenBurns: "zoom-out",
      panX: 22,
      panY: -6,
    },
    {
      indexLabel: "03",
      eyebrow: "DINH THỰ BIỂN & VỊNH SƠN TRÀ",
      title: "Mỹ Khê · Đà Nẵng",
      telemetry: "Hồ bơi vô cực · Sở hữu lâu dài · 2026–2027",
      src: "images/brand/hero-waterfront-villa-2027.jpg",
      kenBurns: "zoom-in",
      panX: -20,
      panY: 8,
    },
  ],
};

function makePlates(
  p1: [string, string],
  p2: [string, string],
  p3: [string, string],
): [TourPlate, TourPlate, TourPlate] {
  return [
    { src: p1[0], caption: p1[1], kenBurns: "zoom-in", panX: -22, panY: -6 },
    { src: p2[0], caption: p2[1], kenBurns: "zoom-out", panX: 20, panY: -4 },
    { src: p3[0], caption: p3[1], kenBurns: "zoom-in", panX: -18, panY: 6 },
  ];
}

export const PROPERTY_TOURS_CATALOG: PropertyCinemaTourProps[] = [
  // ───────────── 7 FLAGSHIP PROJECT & LUXURY SEGMENT TOURS ─────────────
  {
    id: "tour-metropole",
    outputFile: "tour-metropole.mp4",
    category: "DỰ ÁN TÂM ĐIỂM · SONKIM LAND",
    title: "The Metropole Thủ Thiêm",
    location: "Thủ Đức · TP. Hồ Chí Minh",
    priceLabel: "Từ 128 triệu/m²",
    specsLabel: "7,6 ha · Sổ hồng 2026",
    plates: makePlates(
      ["images/projects/the-metropole-thu-thiem/cover-2027.jpg", "Quần thể tháp hạng sang & Cầu Ba Son"],
      ["images/projects/the-metropole-thu-thiem/promenade-2027.jpg", "Tuyến phố dạo bộ ven sông Thủ Thiêm"],
      ["images/projects/the-metropole-thu-thiem/amenity-2027.jpg", "Hồ bơi vô cực muối khoáng nhìn trọn Quận 1"],
    ),
  },
  {
    id: "tour-vinhomes",
    outputFile: "tour-vinhomes.mp4",
    category: "DỰ ÁN TÂM ĐIỂM · VINHOMES",
    title: "Vinhomes Central Park",
    location: "Bình Thạnh · TP. Hồ Chí Minh",
    priceLabel: "Từ 91 triệu/m²",
    specsLabel: "43,9 ha · Công viên 14 ha",
    plates: makePlates(
      ["images/projects/vinhomes-central-park/cover-2027.jpg", "Quần thể Landmark 81 trực diện sông Sài Gòn"],
      ["images/projects/vinhomes-central-park/promenade-2027.jpg", "Đại công viên ven sông Central Park 14 ha"],
      ["images/projects/vinhomes-central-park/amenity-2027.jpg", "Hồ bơi nội khu & Bến du thuyền 5 sao"],
    ),
  },
  {
    id: "tour-masteri",
    outputFile: "tour-masteri.mp4",
    category: "DỰ ÁN TÂM ĐIỂM · MASTERISE HOMES",
    title: "Masteri Thảo Điền",
    location: "Thủ Đức · TP. Hồ Chí Minh",
    priceLabel: "Từ 81 triệu/m²",
    specsLabel: "8 ha · Kết nối Metro số 1",
    plates: makePlates(
      ["images/projects/masteri-thao-dien/cover-2027.jpg", "Mặt đứng quần thể tháp Masteri Thảo Điền"],
      ["images/projects/masteri-thao-dien/promenade-2027.jpg", "Trục TOD Võ Nguyên Giáp & Ga Metro An Phú"],
      ["images/projects/masteri-thao-dien/amenity-2027.jpg", "Hồ bơi resort & Vườn nhiệt đới nội khu"],
    ),
  },
  {
    id: "tour-tayho",
    outputFile: "tour-tayho.mp4",
    category: "DỰ ÁN TÂM ĐIỂM · DAEWOO E&C",
    title: "Starlake Tây Hồ Tây",
    location: "Tây Hồ · Hà Nội",
    priceLabel: "Từ 138 triệu/m²",
    specsLabel: "186 ha · Hồ điều hoà 4,5 ha",
    plates: makePlates(
      ["images/projects/starlake-tay-ho-tay/cover-2027.jpg", "Kiến trúc biệt thự & Đô thị quốc tế Starlake"],
      ["images/projects/starlake-tay-ho-tay/promenade-2027.jpg", "Trục cảnh quan & Hồ điều hoà trung tâm 4,5 ha"],
      ["images/projects/starlake-tay-ho-tay/amenity-2027.jpg", "Clubhouse 5 sao & Compound an ninh đa lớp"],
    ),
  },
  {
    id: "tour-beach",
    outputFile: "tour-beach.mp4",
    category: "DỰ ÁN TÂM ĐIỂM · SUN PROPERTY",
    title: "Sun Cosmo Residence Đà Nẵng",
    location: "Sơn Trà · Đà Nẵng",
    priceLabel: "Từ 72 triệu/m²",
    specsLabel: "3,5 ha · Sông Hàn & Mỹ Khê",
    plates: makePlates(
      ["images/projects/sun-cosmo-residence-da-nang/cover-2027.jpg", "Tháp biểu tượng Panoma ven sông Hàn"],
      ["images/projects/sun-cosmo-residence-da-nang/promenade-2027.jpg", "Giao lộ vàng Cầu Trần Thị Lý – Biển Mỹ Khê"],
      ["images/projects/sun-cosmo-residence-da-nang/amenity-2027.jpg", "Hồ bơi chân mây & Ban công đón bình minh"],
    ),
  },
  {
    id: "tour-penthouse",
    outputFile: "tour-penthouse.mp4",
    category: "BÁN · PENTHOUSE ĐỘC BẢN",
    title: "Sky Penthouse 4PN sân vườn riêng Quận 1",
    location: "Quận 1 · TP. Hồ Chí Minh",
    priceLabel: "68 tỷ",
    specsLabel: "320 m² · 4PN · 5WC",
    plates: makePlates(
      ["images/units/1002/01-exterior.jpg", "Hồ bơi tràn bờ trên không & Đại sảnh thông tầng"],
      ["images/units/1002/02-living.jpg", "Sân vườn thượng uyển & Lounge tầng thượng"],
      ["images/units/1002/03-interior.jpg", "Phòng khách & Bàn tiệc Panorama 360°"],
    ),
  },
  {
    id: "tour-villa",
    outputFile: "tour-villa.mp4",
    category: "BÁN · BIỆT THỰ VEN SÔNG",
    title: "Biệt thự Thảo Điền 5PN sân vườn 400m²",
    location: "Thủ Đức · TP. Hồ Chí Minh",
    priceLabel: "135 tỷ",
    specsLabel: "520 m² · 5PN · Bến du thuyền",
    plates: makePlates(
      ["images/units/1004/01-exterior.jpg", "Hồ bơi ven sông & Bến du thuyền riêng"],
      ["images/units/1004/02-living.jpg", "Đại sảnh phòng khách thông tầng gỗ Teak"],
      ["images/units/1004/03-interior.jpg", "Suite Master tầng lầu mở ra sông Sài Gòn"],
    ),
  },

  // ───────────── 8 DEDICATED UNIT CINEMA TOURS ─────────────
  {
    id: "tour-unit-1003",
    outputFile: "tour-unit-1003.mp4",
    category: "CHO THUÊ · CĂN HỘ LÕI QUẬN 1",
    title: "Căn hộ 1PN Bến Thành – Hàm Nghi",
    location: "Quận 1 · TP. Hồ Chí Minh",
    priceLabel: "22 triệu/tháng",
    specsLabel: "55 m² · 1PN · Full nội thất",
    plates: makePlates(
      ["images/units/1003/01-exterior.jpg", "Phòng khách & Ban công xanh view Bitexco"],
      ["images/units/1003/02-living.jpg", "Đảo bếp Marble & Quầy bar ăn sáng"],
      ["images/units/1003/03-interior.jpg", "Phòng ngủ 1PN cửa kính hướng Quận 1"],
    ),
  },
  {
    id: "tour-unit-1007",
    outputFile: "tour-unit-1007.mp4",
    category: "BÁN · NHÀ PHỐ THƯƠNG MẠI",
    title: "Nhà phố 4 tầng Phú Mỹ Hưng có thang máy",
    location: "Quận 7 · TP. Hồ Chí Minh",
    priceLabel: "32 tỷ",
    specsLabel: "300 m² · 4 tầng · 5PN",
    plates: makePlates(
      ["images/units/1007/01-exterior.jpg", "Mặt tiền đá Travertine đại lộ Nguyễn Đức Cảnh"],
      ["images/units/1007/02-living.jpg", "Sảnh Showroom thông tầng & Quầy lễ tân"],
      ["images/units/1007/03-interior.jpg", "Phòng khách & Bàn ăn gia đình tầng lầu"],
    ),
  },
  {
    id: "tour-unit-1011",
    outputFile: "tour-unit-1011.mp4",
    category: "CHO THUÊ · VĂN PHÒNG HẠNG B",
    title: "Sàn văn phòng 150m² Biophilic Quận 3",
    location: "Quận 3 · TP. Hồ Chí Minh",
    priceLabel: "75 triệu/tháng",
    specsLabel: "150 m² · 25 nhân sự · Full setup",
    plates: makePlates(
      ["images/units/1011/01-facade.jpg", "Sàn văn phòng hạng B đường Võ Văn Tần"],
      ["images/units/1011/02-open-workspace.jpg", "Không gian làm việc mở ngập ánh sáng tự nhiên"],
      ["images/units/1011/03-boardroom.jpg", "Phòng họp kính cách âm & Pantry Lounge"],
    ),
  },
  {
    id: "tour-unit-1012",
    outputFile: "tour-unit-1012.mp4",
    category: "BÁN · NHÀ PHỐ HIỆN ĐẠI",
    title: "Nhà phố 3 tầng giếng trời Gò Vấp",
    location: "Gò Vấp · TP. Hồ Chí Minh",
    priceLabel: "5,6 tỷ",
    specsLabel: "120 m² · 3 tầng · 3PN",
    plates: makePlates(
      ["images/units/1012/01-exterior.jpg", "Mặt tiền tối giản phủ mảng xanh mát"],
      ["images/units/1012/02-living.jpg", "Không gian thông tầng & Giếng trời trung tâm"],
      ["images/units/1012/03-interior.jpg", "Phòng ngủ tầng lầu thoáng sáng tự nhiên"],
    ),
  },
  {
    id: "tour-unit-2002",
    outputFile: "tour-unit-2002.mp4",
    category: "CHO THUÊ · CĂN HỘ VIEW HỒ TÂY",
    title: "Căn hộ 2PN Bắc Âu ôm trọn Hồ Tây",
    location: "Tây Hồ · Hà Nội",
    priceLabel: "28 triệu/tháng",
    specsLabel: "85 m² · 2PN · 2WC",
    plates: makePlates(
      ["images/units/2002/01-exterior.jpg", "Phòng khách & Bàn ăn Bắc Âu view Hồ Tây"],
      ["images/units/2002/02-living.jpg", "Góc thưởng trà gỗ óc chó đón nắng sớm"],
      ["images/units/2002/03-interior.jpg", "Phòng ngủ Master tĩnh lặng hướng mặt hồ"],
    ),
  },
  {
    id: "tour-unit-3002",
    outputFile: "tour-unit-3002.mp4",
    category: "BÁN · BIỆT THỰ NGHỈ DƯỠNG",
    title: "Biệt thự biển Ngũ Hành Sơn hồ bơi riêng",
    location: "Ngũ Hành Sơn · Đà Nẵng",
    priceLabel: "38 tỷ",
    specsLabel: "450 m² · 6PN · Cách biển 200m",
    plates: makePlates(
      ["images/units/3002/01-exterior.jpg", "Hồ bơi riêng & Rặng dừa nhiệt đới sát biển"],
      ["images/units/3002/02-living.jpg", "Đại sảnh phòng khách Villa mở ra sân vườn"],
      ["images/units/3002/03-interior.jpg", "Suite Master chuẩn Resort 5 sao hướng biển"],
    ),
  },
  {
    id: "tour-unit-3003",
    outputFile: "tour-unit-3003.mp4",
    category: "BÁN · ĐẤT NỀN VEN SÔNG HÀN",
    title: "Đất nền 100m² khu đô thị ven sông Hàn",
    location: "Hải Châu · Đà Nẵng",
    priceLabel: "6,2 tỷ",
    specsLabel: "100 m² · Đường 10m5 · Sổ hồng",
    plates: makePlates(
      ["images/units/3003/01-riverfront-plot.jpg", "Mặt tiền lô đất vuông vức ven sông Hàn"],
      ["images/units/3003/02-boulevard-access.jpg", "Hạ tầng đại lộ 10m5 & Vỉa hè điện âm"],
      ["images/units/3003/03-masterplan-axis.jpg", "Trục cảnh quan khu đô thị & Sông Hàn"],
    ),
  },
  {
    id: "tour-unit-3004",
    outputFile: "tour-unit-3004.mp4",
    category: "CHO THUÊ · CĂN HỘ VIEW CẦU RỒNG",
    title: "Căn hộ 1PN trực diện Cầu Rồng – Sông Hàn",
    location: "Sơn Trà · Đà Nẵng",
    priceLabel: "11 triệu/tháng",
    specsLabel: "50 m² · 1PN · Full nội thất",
    plates: makePlates(
      ["images/units/3004/01-exterior.jpg", "Phòng khách & Ban công trực diện Cầu Rồng"],
      ["images/units/3004/02-living.jpg", "Góc thư giãn ban công kính đón gió biển"],
      ["images/units/3004/03-interior.jpg", "Phòng ngủ 1PN kính góc ngắm sông Hàn"],
    ),
  },
];
