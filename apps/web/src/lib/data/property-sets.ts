import type { PropertyType, TourHotspotLink, TourScene } from "../types";
import {
  ARCHETYPE_PANORAMAS,
  IMAGES,
  PANORAMA_ATLAS,
  PANORAMA_SCENES,
  PROJECT_MEDIA,
  UNIT_GALLERIES,
  UNIT_PANORAMAS,
  UNIT_VIDEO_TOURS,
  VIDEO_TOURS,
} from "./images";

/**
 * UNIFIED PROPERTY IMAGE SET REGISTRY (2026–2027)
 * Kiến trúc đồng bộ hoá tài nguyên đa phương tiện cho từng loại hình sản phẩm trong dự án & tin đăng:
 *   1. Bộ ảnh kiến trúc đồng nhất phong cách vật liệu & ánh sáng (`images`: Mặt đứng/Tầm nhìn -> Khách/Bếp -> Phòng chính)
 *   2. Phim hành trình kiến trúc H.264 30fps (`videoUrl`) khớp phân khúc & bối cảnh đô thị
 *   3. Không gian cầu 360° Equirectangular 2:1 liền mạch (`tourScenes`) kèm cổng dịch chuyển liên phòng (`hotspots`)
 *   4. Thông số mặt bằng điển hình (`bedrooms`, `bathrooms`, `typicalAreaM2`) khớp 1:1 với CAD 2D & Mô hình nội thất 3D
 */
export interface PropertyImageSet {
  id: string;
  projectSlug?: string;
  unitCode: string; // e.g. "MTP-1BR", "MTP-2BR-CORNER", "MTP-3BR-OPERA", "MTP-PENTHOUSE"
  name: string; // e.g. "Căn hộ 2PN Góc View Sông & Cầu Ba Son"
  propertyType: PropertyType;
  bedrooms: number;
  bathrooms: number;
  typicalAreaM2: number;
  priceFromLabel: string; // e.g. "Từ 12,5 tỷ"
  designStyle: string; // e.g. "Contemporary Italian Travertine & Walnut"
  lightingMood: string; // e.g. "Hoàng hôn ven sông Sài Gòn"
  materialSpecs: string[]; // e.g. ["Đá Travertine Ý", "Gỗ sồi xương cá 15mm", "Kính Low-E kịch trần", "Thiết bị bếp Bosch/Miele"]
  images: string[]; // Cohesive exterior/view + living/kitchen + master suite
  videoUrl: string; // Matched walkthrough video
  tourScenes: TourScene[]; // Matched spherical 360° scenes + doorway hotspots
}

function portalHotspots(
  nextIdx: number,
  nextLabel: string,
  prevIdx: number,
  prevLabel: string,
  altIdx?: number,
  altLabel?: string,
): TourHotspotLink[] {
  const links: TourHotspotLink[] = [
    { targetIndex: nextIdx, label: `→ Đi tới: ${nextLabel}`, yaw: 36, pitch: -8 },
    { targetIndex: prevIdx, label: `← Quay lại: ${prevLabel}`, yaw: -138, pitch: -6 },
  ];
  if (altIdx !== undefined && altLabel) {
    links.push({ targetIndex: altIdx, label: `↗ Mở lối: ${altLabel}`, yaw: -46, pitch: -7 });
  }
  return links;
}

function buildCohesiveSetTour(
  panoSrc: string,
  panoLabel: string,
  panoHint: string,
  rooms: [
    { id: string; label: string; src: string; hint: string },
    { id: string; label: string; src: string; hint: string },
    { id: string; label: string; src: string; hint: string },
  ],
): TourScene[] {
  return [
    {
      roomId: "panorama",
      label: panoLabel,
      src: panoSrc,
      hint: panoHint,
      hotspots: portalHotspots(1, rooms[0].label, 3, rooms[2].label, 2, rooms[1].label),
    },
    {
      roomId: rooms[0].id,
      label: rooms[0].label,
      src: rooms[0].src,
      hint: rooms[0].hint,
      hotspots: portalHotspots(2, rooms[1].label, 0, panoLabel, 3, rooms[2].label),
    },
    {
      roomId: rooms[1].id,
      label: rooms[1].label,
      src: rooms[1].src,
      hint: rooms[1].hint,
      hotspots: portalHotspots(3, rooms[2].label, 1, rooms[0].label, 0, panoLabel),
    },
    {
      roomId: rooms[2].id,
      label: rooms[2].label,
      src: rooms[2].src,
      hint: rooms[2].hint,
      hotspots: portalHotspots(0, panoLabel, 2, rooms[1].label, 1, rooms[0].label),
    },
  ];
}

/**
 * 15 BỘ TÀI NGUYÊN LOẠI HÌNH ĐIỂN HÌNH THEO DỰ ÁN (5 dự án × 3 loại hình căn điển hình = 15 bộ chuẩn)
 */
export const PROJECT_UNIT_SETS: Record<string, PropertyImageSet[]> = {
  "the-metropole-thu-thiem": [
    {
      id: "set-mtp-1br",
      projectSlug: "the-metropole-thu-thiem",
      unitCode: "MTP-1BR",
      name: "Căn hộ 1PN Luxury View Nội khu & Quận 1",
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 56,
      priceFromLabel: "Từ 7,4 tỷ",
      designStyle: "Contemporary Italian Oak & Brushed Brass",
      lightingMood: "Nắng sớm hướng sông Sài Gòn & Quận 1",
      materialSpecs: [
        "Sàn gỗ sồi kỹ thuật 15mm chống ẩm",
        "Đảo bếp đá Marble trắng vân mây",
        "Kính hộp Low-E 2 lớp cách âm nhiệt",
        "Thiết bị bếp âm tủ Bosch & khoá thông minh",
      ],
      images: [
        ...UNIT_GALLERIES["1003"],
        PROJECT_MEDIA["the-metropole-thu-thiem"].images[2],
      ],
      videoUrl: UNIT_VIDEO_TOURS["1003"],
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["1003"],
        "Toàn cảnh 360° Ban công sông Sài Gòn – Metropole",
        "Không gian kính tràn nhìn về lõi tài chính Quận 1 & cầu Ba Son",
        [
          {
            id: "living",
            label: "Phòng khách & Ban công xanh hướng Quận 1",
            src: UNIT_GALLERIES["1003"][0],
            hint: "Cửa kính khung mảnh lùa rộng nối liền sofa sáng màu và khu tiếp khách",
          },
          {
            id: "kitchen",
            label: "Đảo bếp Marble & Bàn ăn 4 ghế",
            src: UNIT_GALLERIES["1003"][1],
            hint: "Đảo đá trắng tích hợp chậu rửa đồng thau và hệ tủ bếp kịch trần",
          },
          {
            id: "master",
            label: "Phòng ngủ Master cách âm 2 lớp kính",
            src: UNIT_GALLERIES["1003"][2],
            hint: "Phòng ngủ khép kín đồng bộ hệ tủ kính tối màu và sàn gỗ ấm áp",
          },
        ],
      ),
    },
    {
      id: "set-mtp-2br-corner",
      projectSlug: "the-metropole-thu-thiem",
      unitCode: "MTP-2BR-CORNER",
      name: "Căn hộ 2PN Góc View Sông & Cầu Ba Son",
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 98,
      priceFromLabel: "Từ 12,5 tỷ",
      designStyle: "Contemporary Italian Travertine & Walnut",
      lightingMood: "Hoàng hôn ven sông Sài Gòn",
      materialSpecs: [
        "Đá Travertine Ý nguyên tấm",
        "Gỗ óc chó tự nhiên & sàn xương cá 15mm",
        "Kính Low-E kịch trần cao 3,2m",
        "Thiết bị bếp Bosch/Miele & vệ sinh Gessi",
      ],
      images: [
        ...UNIT_GALLERIES["1001"],
        PROJECT_MEDIA["the-metropole-thu-thiem"].images[0],
      ],
      videoUrl: VIDEO_TOURS.tourMetropole,
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.metropole,
        "Toàn cảnh 360° Căn góc 2PN Sông Sài Gòn",
        "Góc nhìn trực diện cầu Ba Son & đường chân trời Quận 1 lúc hoàng hôn",
        [
          {
            id: "living",
            label: "Phòng khách kính góc & Ban công sông Sài Gòn",
            src: UNIT_GALLERIES["1001"][0],
            hint: "Không gian tiếp khách ốp đá travertine và gỗ óc chó ôm trọn mặt sông",
          },
          {
            id: "kitchen",
            label: "Đảo bếp đá Travertine & Bàn ăn mở",
            src: UNIT_GALLERIES["1001"][1],
            hint: "Đảo bếp waterfall kết nối liền mạch bàn ăn 6 ghế và tủ rượu âm tường",
          },
          {
            id: "master",
            label: "Phòng ngủ Master gỗ óc chó & WC khép kín",
            src: UNIT_GALLERIES["1001"][2],
            hint: "Phòng ngủ chính tích hợp hệ tủ áo kính kịch trần và phòng tắm đá tự nhiên",
          },
        ],
      ),
    },
    {
      id: "set-mtp-penthouse",
      projectSlug: "the-metropole-thu-thiem",
      unitCode: "MTP-PENTHOUSE",
      name: "Sky Penthouse 4PN Hồ bơi riêng & Panorama 360°",
      propertyType: "can-ho",
      bedrooms: 4,
      bathrooms: 5,
      typicalAreaM2: 320,
      priceFromLabel: "Từ 58,0 tỷ",
      designStyle: "Bespoke Sky Villa Calacatta Marble & Bronze",
      lightingMood: "Chạng vạng rực sáng toàn cảnh Sài Gòn",
      materialSpecs: [
        "Đá cẩm thạch Calacatta Borghini tuyển chọn",
        "Đại sảnh thông tầng cao 6,2m",
        "Hồ bơi tràn bờ muối khoáng & sân vườn riêng",
        "Thang máy sảnh riêng & quản trị Smarthome KNX",
      ],
      images: [
        ...UNIT_GALLERIES["1002"],
        PROJECT_MEDIA["the-metropole-thu-thiem"].images[1],
      ],
      videoUrl: VIDEO_TOURS.tourPenthouse,
      tourScenes: PANORAMA_SCENES.penthouse,
    },
  ],

  "vinhomes-central-park": [
    {
      id: "set-vcp-1br",
      projectSlug: "vinhomes-central-park",
      unitCode: "VCP-1BR",
      name: "Căn hộ 1PN Tinh gọn Cận ga Metro Tân Cảng",
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 52,
      priceFromLabel: "Từ 4,8 tỷ",
      designStyle: "Modern Urban Light Oak & Warm Neutral",
      lightingMood: "Nắng mai nhìn xuống thảm xanh nội khu",
      materialSpecs: [
        "Sàn gỗ công nghiệp HDF chống ẩm tiêu chuẩn Đức",
        "Hệ vách lam gỗ sồi phân tách thông minh",
        "Cửa kính toàn chiều cao đón sáng tự nhiên",
        "Thiết bị vệ sinh Toto & khoá vân tay thông minh",
      ],
      images: [
        ...UNIT_GALLERIES["1009"],
        IMAGES.vinhomesPark,
      ],
      videoUrl: VIDEO_TOURS.tourVinhomes,
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["1009"],
        "Toàn cảnh 360° Nội khu Vinhomes Central Park",
        "Không gian sống hiện đại kết nối nhanh ga Metro Tân Cảng & công viên ven sông",
        [
          {
            id: "living",
            label: "Không gian tiếp khách & Lam gỗ thông minh",
            src: UNIT_GALLERIES["1009"][0],
            hint: "Thiết kế tối ưu diện tích kết nối khu bếp từ và ban công thoáng sáng",
          },
          {
            id: "exterior",
            label: "Mặt đứng tháp căn hộ & Mảng xanh nội khu",
            src: UNIT_GALLERIES["1009"][1],
            hint: "Hệ ban công phủ xanh nhìn xuống trục tiện ích khép kín",
          },
          {
            id: "bathroom",
            label: "Phòng tắm vách kính & Hệ tủ kịch trần",
            src: UNIT_GALLERIES["1009"][2],
            hint: "Khu vệ sinh vách kính cường lực khô thoáng đồng bộ gỗ sồi sáng",
          },
        ],
      ),
    },
    {
      id: "set-vcp-2br-landmark",
      projectSlug: "vinhomes-central-park",
      unitCode: "VCP-2BR-CORNER",
      name: "Căn hộ 2PN Góc Trực diện Landmark 81 & Công viên 14ha",
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 80,
      priceFromLabel: "Từ 7,2 tỷ",
      designStyle: "Modern Luxury Light Oak & Champagne Glass",
      lightingMood: "Hoàng hôn phản chiếu tháp Landmark 81",
      materialSpecs: [
        "Sàn gỗ sồi sáng bản rộng phòng khách & phòng ngủ",
        "Hệ kính góc Panorama hướng thẳng Landmark 81",
        "Tủ bếp Acrylic bóng gương kết hợp đá thạch anh",
        "Điều hoà trung tâm âm trần ống gió Daikin",
      ],
      images: [
        ...UNIT_GALLERIES["1008"],
        PROJECT_MEDIA["vinhomes-central-park"].images[0],
      ],
      videoUrl: VIDEO_TOURS.tourVinhomes,
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.vinhomes,
        "Toàn cảnh 360° Tầm nhìn trực diện Landmark 81",
        "Tầm nhìn biểu tượng Landmark 81, bến du thuyền & công viên 14 ha",
        [
          {
            id: "master",
            label: "Phòng ngủ Master trực diện Landmark 81",
            src: UNIT_GALLERIES["1008"][0],
            hint: "Khung kính kịch trần thu trọn biểu tượng Landmark 81 và sông Sài Gòn",
          },
          {
            id: "living",
            label: "Phòng khách căn góc kính tràn ngập sáng",
            src: UNIT_GALLERIES["1008"][1],
            hint: "Không gian sinh hoạt chung lát gỗ sồi sáng liên thông bàn ăn gia đình",
          },
          {
            id: "bed2",
            label: "Phòng ngủ 2 ốp lam gỗ ấm áp",
            src: UNIT_GALLERIES["1008"][2],
            hint: "Phòng ngủ phụ vuông vức đón ánh sáng tự nhiên không góc chết",
          },
        ],
      ),
    },
    {
      id: "set-vcp-3br-park",
      projectSlug: "vinhomes-central-park",
      unitCode: "VCP-3BR-PARK",
      name: "Căn hộ 3PN Panorama Công viên Ven sông & Bến du thuyền",
      propertyType: "can-ho",
      bedrooms: 3,
      bathrooms: 2,
      typicalAreaM2: 118,
      priceFromLabel: "Từ 11,4 tỷ",
      designStyle: "Executive Riverfront Crema Marble & Timber",
      lightingMood: "Gió sông thoáng mát từ đại công viên 14ha",
      materialSpecs: [
        "Đá tự nhiên Crema Marfil khu phòng khách – bàn ăn",
        "Ban công kính cường lực dài 6,5m hướng công viên",
        "Bếp đảo tách biệt logia giặt phơi kín đáo",
        "Thiết bị vệ sinh Duravit & sen tắm Hansgrohe",
      ],
      images: [
        ...UNIT_GALLERIES["1006"],
        PROJECT_MEDIA["vinhomes-central-park"].images[1],
      ],
      videoUrl: VIDEO_TOURS.tourVinhomes,
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["1006"],
        "Toàn cảnh 360° Đại công viên ven sông 14 ha",
        "Mặt bằng 3PN 118m² vuông vức mở tầm nhìn xanh bất tận dọc bờ sông",
        [
          {
            id: "exterior",
            label: "Tầm nhìn Công viên ven sông & Hồ cảnh quan",
            src: UNIT_GALLERIES["1006"][0],
            hint: "Trục cảnh quan công viên xanh mát trải rộng ngay dưới chân toà tháp",
          },
          {
            id: "living",
            label: "Phòng khách & Bàn ăn 118m² thoáng gió Nam",
            src: UNIT_GALLERIES["1006"][1],
            hint: "Không gian sinh hoạt rộng rãi cho gia đình đa thế hệ",
          },
          {
            id: "master",
            label: "Phòng ngủ Master ban công nhìn ra mảng xanh",
            src: UNIT_GALLERIES["1006"][2],
            hint: "Phòng ngủ lớn kèm WC khép kín và ban công riêng thư thái",
          },
        ],
      ),
    },
  ],

  "masteri-thao-dien": [
    {
      id: "set-mtd-1br",
      projectSlug: "masteri-thao-dien",
      unitCode: "MTD-1BR-METRO",
      name: "Căn hộ 1PN TOD Kết nối Cầu bộ hành Metro An Phú",
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 52,
      priceFromLabel: "Từ 4,3 tỷ",
      designStyle: "Japandi Hinoki Timber & Soft Linen",
      lightingMood: "Nắng sớm trong trẻo hướng đại lộ Metro",
      materialSpecs: [
        "Gỗ sáng tự nhiên phong cách Japandi tối giản",
        "Hệ tủ bếp chữ L mặt đá thạch anh chống bám bẩn",
        "Cửa trượt tiết kiệm không gian & kính cách âm",
        "Kết nối trực tiếp TTTM Vincom Mega Mall khối đế",
      ],
      images: [
        ...UNIT_GALLERIES["2007"],
        PROJECT_MEDIA["masteri-thao-dien"].images[1],
      ],
      videoUrl: VIDEO_TOURS.tourMasteri,
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["2007"],
        "Toàn cảnh 360° Trục TOD Metro An Phú",
        "Không gian căn hộ 1PN thanh lịch dành cho chuyên gia quốc tế tại Thảo Điền",
        [
          {
            id: "living",
            label: "Phòng khách Japandi ngập nắng sớm",
            src: UNIT_GALLERIES["2007"][0],
            hint: "Bố cục tiếp khách gỗ sáng tinh gọn mở ra khung cửa xanh mát",
          },
          {
            id: "kitchen",
            label: "Bếp chữ L gỗ tự nhiên & Bàn ăn đôi",
            src: UNIT_GALLERIES["2007"][1],
            hint: "Không gian bếp nấu đầy đủ công năng liên thông bàn ăn ấm cúng",
          },
          {
            id: "master",
            label: "Phòng ngủ khép kín yên tĩnh",
            src: UNIT_GALLERIES["2007"][2],
            hint: "Phòng ngủ riêng tư tối ưu lưu trữ cho nhịp sống hiện đại",
          },
        ],
      ),
    },
    {
      id: "set-mtd-2br",
      projectSlug: "masteri-thao-dien",
      unitCode: "MTD-2BR-POOL",
      name: "Căn hộ 2PN View Hồ bơi Nội khu & Vườn nhiệt đới",
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 75,
      priceFromLabel: "Từ 6,1 tỷ",
      designStyle: "Scandinavian Herringbone Oak & Cove Lighting",
      lightingMood: "Ánh sáng tự nhiên dịu nhẹ suốt ngày",
      materialSpecs: [
        "Sàn gỗ sồi lát xương cá ấm cúng",
        "Trần thạch cao giật cấp hắt sáng LED ấm 3000K",
        "Phòng ngủ phụ kính góc linh hoạt làm việc",
        "Thiết bị bếp Teka & máy giặt sấy logia riêng",
      ],
      images: [
        ...UNIT_GALLERIES["2005"],
        PROJECT_MEDIA["masteri-thao-dien"].images[2],
      ],
      videoUrl: VIDEO_TOURS.tourMasteri,
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["2005"],
        "Toàn cảnh 360° Hồ bơi & Mảng xanh Thảo Điền",
        "Căn hộ 2PN tiêu chuẩn gia đình trẻ với hơn 60% diện tích toàn khu dành cho cây xanh",
        [
          {
            id: "living",
            label: "Phòng khách & Ban công thoáng rộng",
            src: UNIT_GALLERIES["2005"][0],
            hint: "Phòng khách mở thẳng ra ban công đón gió tự nhiên",
          },
          {
            id: "master",
            label: "Phòng ngủ Master trần hắt sáng hiện đại",
            src: UNIT_GALLERIES["2005"][1],
            hint: "Phòng ngủ lớn tích hợp vách gỗ đầu giường và WC khép kín",
          },
          {
            id: "bed2",
            label: "Phòng ngủ 2 kính góc sàn gỗ xương cá",
            src: UNIT_GALLERIES["2005"][2],
            hint: "Hai mặt kính sáng thoáng phù hợp làm phòng trẻ em hoặc phòng làm việc",
          },
        ],
      ),
    },
    {
      id: "set-mtd-3br-nordic",
      projectSlug: "masteri-thao-dien",
      unitCode: "MTD-3BR-CORNER",
      name: "Căn hộ 3PN Góc Bắc Âu View Trực diện Thảo Điền & Metro",
      propertyType: "can-ho",
      bedrooms: 3,
      bathrooms: 2,
      typicalAreaM2: 96,
      priceFromLabel: "Từ 8,4 tỷ",
      designStyle: "Scandinavian White Oak & Botanical Living",
      lightingMood: "Nắng ban mai ngập tràn không gian Bắc Âu",
      materialSpecs: [
        "Tông gỗ sồi sáng Bắc Âu đồng bộ toàn căn",
        "Cửa kính lùa rộng nối liền ban công cây nhiệt đới",
        "Bếp đảo kết hợp bàn ăn 6 ghế và logia phơi riêng",
        "Kính cản nhiệt Low-E & hệ lọc nước trung tâm",
      ],
      images: [
        ...UNIT_GALLERIES["1005"],
        PROJECT_MEDIA["masteri-thao-dien"].images[0],
      ],
      videoUrl: VIDEO_TOURS.tourMasteri,
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.masteri,
        "Toàn cảnh 360° Căn góc 3PN Bắc Âu Masteri",
        "Tầm nhìn hồ bơi resort khối đế, tuyến Metro số 1 & bán đảo Thảo Điền",
        [
          {
            id: "exterior",
            label: "Tầm nhìn hồ bơi nội khu & Bán đảo Thảo Điền",
            src: UNIT_GALLERIES["1005"][0],
            hint: "Góc nhìn cao thoáng xuống hồ bơi xanh ngọc và khúc uốn sông Sài Gòn",
          },
          {
            id: "living",
            label: "Phòng khách Bắc Âu ngập tràn ánh nắng",
            src: UNIT_GALLERIES["1005"][1],
            hint: "Sofa kem trang nhã và sàn gỗ sồi sáng kết nối ban công cây xanh",
          },
          {
            id: "master",
            label: "Phòng ngủ Master cửa kính tràn đón gió",
            src: UNIT_GALLERIES["1005"][2],
            hint: "Không gian nghỉ ngơi thư thái đồng bộ chất liệu với phòng khách",
          },
        ],
      ),
    },
  ],

  "starlake-tay-ho-tay": [
    {
      id: "set-stl-2br-lake",
      projectSlug: "starlake-tay-ho-tay",
      unitCode: "STL-2BR-LAKE",
      name: "Căn hộ 2PN Bắc Âu – Gỗ Óc Chó View Hồ Tây",
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 85,
      priceFromLabel: "Từ 11,8 tỷ",
      designStyle: "Nordic Herringbone Oak & American Walnut",
      lightingMood: "Sương sớm thanh bình trên mặt Hồ Tây",
      materialSpecs: [
        "Sàn gỗ sồi lát xương cá 18mm tiêu chuẩn Hàn Quốc",
        "Hệ tủ âm tường & góc trà gỗ óc chó Bắc Mỹ",
        "Khung kính hộp 3 lớp cách nhiệt & chống ồn",
        "Sưởi sàn phòng tắm & cấp khí tươi lọc bụi mịn HEPA",
      ],
      images: [
        ...UNIT_GALLERIES["2002"],
        PROJECT_MEDIA["starlake-tay-ho-tay"].images[2],
      ],
      videoUrl: UNIT_VIDEO_TOURS["2002"],
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.tayhoCondo,
        "Toàn cảnh 360° Căn hộ Bắc Âu sương sớm Hồ Tây",
        "Sàn gỗ xương cá, ghế Wishbone & khung kính Panorama ôm trọn mặt Hồ Tây",
        [
          {
            id: "living",
            label: "Phòng khách & Bàn ăn Bắc Âu hướng Hồ Tây",
            src: UNIT_GALLERIES["2002"][0],
            hint: "Không gian mở không vách ngăn thu trọn mặt nước Hồ Tây",
          },
          {
            id: "kitchen",
            label: "Góc thưởng trà & Hệ tủ gỗ óc chó",
            src: UNIT_GALLERIES["2002"][1],
            hint: "Chất liệu gỗ trầm ấm áp đón nắng dịu buổi sáng",
          },
          {
            id: "master",
            label: "Phòng ngủ Master tĩnh lặng hướng hồ",
            src: UNIT_GALLERIES["2002"][2],
            hint: "Bảng màu kem – gỗ óc chó đồng bộ tạo chiều sâu nghỉ dưỡng",
          },
        ],
      ),
    },
    {
      id: "set-stl-3br-diplomat",
      projectSlug: "starlake-tay-ho-tay",
      unitCode: "STL-3BR-CORNER",
      name: "Căn hộ 3PN Góc Ngoại giao đoàn View Hồ điều hoà 4,5ha",
      propertyType: "can-ho",
      bedrooms: 3,
      bathrooms: 2,
      typicalAreaM2: 112,
      priceFromLabel: "Từ 15,6 tỷ",
      designStyle: "Korean-Luxury Natural Stone & Warm Timber",
      lightingMood: "Ánh nắng Đông Nam dịu mát nhìn xuống công viên hồ",
      materialSpecs: [
        "Căn góc 3 mặt thoáng không chung vách phòng ngủ",
        "Phòng tắm Master đá tự nhiên kèm bồn ngâm độc lập",
        "Bếp đảo kết hợp hệ tủ kho lưu trữ chuẩn Hàn Quốc",
        "Điều hoà trung tâm VRV & chuông hình nhận diện khuôn mặt",
      ],
      images: [
        ...UNIT_GALLERIES["2003"],
        PROJECT_MEDIA["starlake-tay-ho-tay"].images[1],
      ],
      videoUrl: VIDEO_TOURS.tourTayho,
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["2003"],
        "Toàn cảnh 360° Căn góc 3PN Hồ điều hoà Starlake",
        "3 mặt thoáng đón gió Đông Nam nhìn xuống mặt hồ điều hoà trung tâm 4,5 ha",
        [
          {
            id: "living",
            label: "Phòng khách căn góc kính tràn hướng công viên hồ",
            src: UNIT_GALLERIES["2003"][0],
            hint: "Đưa trọn thảm cây xanh và mặt nước vào không gian tiếp khách",
          },
          {
            id: "master",
            label: "Phòng ngủ Master gỗ tự nhiên hướng Đông Nam",
            src: UNIT_GALLERIES["2003"][1],
            hint: "Không gian chủ nhân ấm áp mở cửa kính rộng đón gió bốn mùa",
          },
          {
            id: "wc_master",
            label: "Phòng tắm Spa bồn ngâm hướng tán cây xanh",
            src: UNIT_GALLERIES["2003"][2],
            hint: "Vách tắm kính đứng và bồn tắm nằm độc lập ngập ánh sáng tự nhiên",
          },
        ],
      ),
    },
    {
      id: "set-stl-villa-indochine",
      projectSlug: "starlake-tay-ho-tay",
      unitCode: "STL-VILLA-5BR",
      name: "Biệt thự Đơn lập 5PN Đông Dương Ven Hồ & Sân vườn",
      propertyType: "biet-thu",
      bedrooms: 5,
      bathrooms: 5,
      typicalAreaM2: 380,
      priceFromLabel: "Từ 95,0 tỷ",
      designStyle: "Heritage Indochine Walnut, Rattan & Lotus Garden",
      lightingMood: "Nắng vàng chiều thu phản chiếu mặt hồ Tây Hồ",
      materialSpecs: [
        "Gỗ óc chó, cửa chớp gỗ lim & mây đan thủ công",
        "Đại sảnh vòm gỗ thông tầng treo đèn lồng lụa",
        "Thang máy kính 450kg, phòng xông hơi & gara 2 ô tô",
        "An ninh compound đa lớp khu biệt thự Starlake",
      ],
      images: [
        ...UNIT_GALLERIES["2001"],
        PROJECT_MEDIA["starlake-tay-ho-tay"].images[0],
      ],
      videoUrl: VIDEO_TOURS.tourTayho,
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.tayhoVilla,
        "Toàn cảnh 360° Đại sảnh Biệt thự Đông Dương",
        "Kiến trúc Indochine sang trọng giao hoà giữa gỗ óc chó, mây đan & mặt nước",
        [
          {
            id: "exterior",
            label: "Kiến trúc biệt thự Đông Dương & Sân vườn hồ sen",
            src: UNIT_GALLERIES["2001"][0],
            hint: "Lối dạo đá tự nhiên qua vườn nhiệt đới dẫn vào sảnh chính",
          },
          {
            id: "living",
            label: "Đại sảnh phòng khách vòm gỗ & Đèn lồng lụa",
            src: UNIT_GALLERIES["2001"][1],
            hint: "Ba vòm cửa lớn mở thẳng ra hồ nước thanh bình",
          },
          {
            id: "master",
            label: "Suite Master cửa chớp gỗ & Ban công hướng hồ",
            src: UNIT_GALLERIES["2001"][2],
            hint: "Không gian nghỉ dưỡng tinh hoa kết hợp gỗ óc chó và mây đan",
          },
        ],
      ),
    },
  ],

  "sun-cosmo-residence-da-nang": [
    {
      id: "set-scr-1br-river",
      projectSlug: "sun-cosmo-residence-da-nang",
      unitCode: "SCR-1BR-HAN",
      name: "Căn hộ 1PN Panoma Ngắm Cầu Rồng & Pháo hoa Sông Hàn",
      propertyType: "can-ho",
      bedrooms: 1,
      bathrooms: 1,
      typicalAreaM2: 50,
      priceFromLabel: "Từ 3,8 tỷ",
      designStyle: "Coastal Contemporary Light Teak & Panorama Glass",
      lightingMood: "Ánh đèn Cầu Rồng & sông Hàn rực rỡ về đêm",
      materialSpecs: [
        "100% căn hộ có ban công kính rộng không khuất tầm nhìn",
        "Sàn SPC kháng nước & chống ăn mòn hơi muối biển",
        "Cửa kính hộp cách âm 2 lớp chuẩn căn hộ nghỉ dưỡng",
        "Tối ưu vận hành lưu trú dòng tiền 6,1%/năm",
      ],
      images: [
        ...UNIT_GALLERIES["3004"],
        PROJECT_MEDIA["sun-cosmo-residence-da-nang"].images[1],
      ],
      videoUrl: UNIT_VIDEO_TOURS["3004"],
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["3004"],
        "Toàn cảnh 360° Ban công sông Hàn & Cầu Rồng",
        "Tầm nhìn trực diện lễ hội pháo hoa quốc tế và nhịp Cầu Rồng trên sông Hàn",
        [
          {
            id: "living",
            label: "Phòng khách & Ban công trực diện Cầu Rồng",
            src: UNIT_GALLERIES["3004"][0],
            hint: "Góc thư giãn ban công tầng cao thu trọn mặt sông Hàn lung linh",
          },
          {
            id: "balcony",
            label: "Ban công kính đón gió giao thoa sông – biển",
            src: UNIT_GALLERIES["3004"][1],
            hint: "Tầm nhìn mở rộng từ sông Hàn tới bán đảo Sơn Trà",
          },
          {
            id: "master",
            label: "Phòng ngủ 1PN kính góc ngắm sông Hàn",
            src: UNIT_GALLERIES["3004"][2],
            hint: "Phòng ngủ khép kín hai mặt kính ngắm trọn thành phố lên đèn",
          },
        ],
      ),
    },
    {
      id: "set-scr-2br-ocean",
      projectSlug: "sun-cosmo-residence-da-nang",
      unitCode: "SCR-2BR-MYKHE",
      name: "Căn hộ 2PN Kính cong Trực diện Biển Mỹ Khê & Sơn Trà",
      propertyType: "can-ho",
      bedrooms: 2,
      bathrooms: 2,
      typicalAreaM2: 78,
      priceFromLabel: "Từ 5,4 tỷ",
      designStyle: "Resort Coastal Sand Travertine & Bleached Teak",
      lightingMood: "Bình minh đại dương rực sáng trên bãi biển Mỹ Khê",
      materialSpecs: [
        "Sàn ban công lát gỗ Teak tự nhiên chịu nắng gió biển",
        "Đảo bếp đá thạch anh trắng san hô kết nối sofa cong",
        "Kính cong Low-E chịu lực bão cấp 12",
        "Thiết bị vệ sinh Kohler mạ PVD chống oxy hoá ven biển",
      ],
      images: [
        ...UNIT_GALLERIES["3001"],
        PROJECT_MEDIA["sun-cosmo-residence-da-nang"].images[2],
      ],
      videoUrl: VIDEO_TOURS.tourBeach,
      tourScenes: buildCohesiveSetTour(
        PANORAMA_ATLAS.beach,
        "Toàn cảnh 360° Căn hộ trực diện biển Mỹ Khê",
        "Không gian mở 360° nhìn thẳng bãi cát trắng Mỹ Khê & bán đảo Sơn Trà",
        [
          {
            id: "exterior",
            label: "Mặt đứng tháp kính cong hướng biển Mỹ Khê",
            src: UNIT_GALLERIES["3001"][0],
            hint: "Kiến trúc lấy cảm hứng nan chiếu Cẩm Nê vươn cao bên bờ biển",
          },
          {
            id: "living",
            label: "Phòng khách & Đảo bếp mở ra đại dương",
            src: UNIT_GALLERIES["3001"][1],
            hint: "Sofa màu cát trắng và đảo bếp sáng thu trọn sắc xanh biển Đông",
          },
          {
            id: "balcony",
            label: "Ban công gỗ Teak đón bình minh trên sóng",
            src: UNIT_GALLERIES["3001"][2],
            hint: "Khoảng hiên nghỉ dưỡng trên cao lý tưởng thưởng trà sáng",
          },
        ],
      ),
    },
    {
      id: "set-scr-shophouse",
      projectSlug: "sun-cosmo-residence-da-nang",
      unitCode: "SCR-COSMO-SHOP",
      name: "Nhà phố Thương mại The Cosmo Mặt tiền Trần Hưng Đạo",
      propertyType: "nha-pho",
      bedrooms: 4,
      bathrooms: 5,
      typicalAreaM2: 240,
      priceFromLabel: "Từ 19,5 tỷ",
      designStyle: "Modern Tropical Commercial Travertine & Double-Height Glass",
      lightingMood: "Nhịp phố thương mại du lịch sôi động bên cầu Trần Thị Lý",
      materialSpecs: [
        "Mặt tiền ốp đá Travertine kem & hệ kính thông tầng cao 6m",
        "Tầng trệt sàn phẳng không cột giữa tối ưu mở showroom/F&B",
        "Trục thang máy kính tách biệt lối lên các tầng căn hộ ở",
        "Sổ hồng sở hữu lâu dài ngay giao điểm sông Hàn – Mỹ Khê",
      ],
      images: [
        ...UNIT_GALLERIES["1007"],
        PROJECT_MEDIA["sun-cosmo-residence-da-nang"].images[0],
      ],
      videoUrl: UNIT_VIDEO_TOURS["1007"],
      tourScenes: buildCohesiveSetTour(
        UNIT_PANORAMAS["1007"],
        "Toàn cảnh 360° Sảnh Shophouse Thương mại The Cosmo",
        "Tầng trệt thông tầng kinh doanh sầm uất kết hợp không gian ở sang trọng tầng trên",
        [
          {
            id: "exterior",
            label: "Mặt tiền đá Travertine đại lộ thương mại",
            src: UNIT_GALLERIES["1007"][0],
            hint: "Vỉa hè rộng thoáng dẫn vào hệ kính thương mại cao 6m",
          },
          {
            id: "living",
            label: "Sảnh Showroom thông tầng & Trục thang máy",
            src: UNIT_GALLERIES["1007"][1],
            hint: "Không gian kinh doanh sang trọng kết nối riêng tư lên các tầng lầu",
          },
          {
            id: "master",
            label: "Không gian sinh hoạt gia chủ trên tầng lầu",
            src: UNIT_GALLERIES["1007"][2],
            hint: "Phòng khách và phòng ăn gia đình tách biệt yên tĩnh nhìn xuống phố xanh",
          },
        ],
      ),
    },
  ],
};

/**
 * 5 BỘ TÀI NGUYÊN KIẾN TRÚC ĐỘC LẬP THEO LOẠI HÌNH BẤT ĐỘNG SẢN THỊ TRƯỜNG
 * (Nhà phố thương mại, Nhà phố hiện đại giếng trời, Biệt thự nghỉ dưỡng, Văn phòng hạng A/B, Đất nền quy hoạch)
 */
export const STANDALONE_PROPERTY_SETS: PropertyImageSet[] = [
  {
    id: "set-std-shophouse",
    unitCode: "NP-SHOPHOUSE-4F",
    name: "Nhà phố thương mại mặt tiền đại lộ (Shophouse 4–6 tầng)",
    propertyType: "nha-pho",
    bedrooms: 5,
    bathrooms: 5,
    typicalAreaM2: 300,
    priceFromLabel: "Từ 24,5 tỷ",
    designStyle: "Contemporary Travertine Commercial Facade & Mezzanine",
    lightingMood: "Nắng sớm đại lộ thương mại sầm uất",
    materialSpecs: [
      "Mặt tiền đá Travertine tự nhiên & kính cường lực cao 6m",
      "Tầng trệt thông tầng mở showroom kết hợp gara ô tô",
      "Thang máy kính 450kg kết nối độc lập các tầng ở",
      "Hệ điều hoà âm trần & PCCC tự động đạt chuẩn kinh doanh",
    ],
    images: [
      ...UNIT_GALLERIES["1007"],
      UNIT_GALLERIES["2004"][0],
    ],
    videoUrl: UNIT_VIDEO_TOURS["1007"],
    tourScenes: buildCohesiveSetTour(
      UNIT_PANORAMAS["1007"],
      "Toàn cảnh 360° Nhà phố thương mại thông tầng",
      "Mô hình nhà phố vừa kinh doanh showroom tầng dưới vừa an cư cao cấp tầng trên",
      [
        {
          id: "exterior",
          label: "Mặt tiền đá Travertine đại lộ rộng",
          src: UNIT_GALLERIES["1007"][0],
          hint: "Vỉa hè rộng đỗ ô tô thuận tiện khai thác thương mại dịch vụ",
        },
        {
          id: "living",
          label: "Sảnh Showroom thông tầng & Quầy lễ tân",
          src: UNIT_GALLERIES["1007"][1],
          hint: "Sàn lát đá tự nhiên đồng bộ tích hợp thang máy riêng",
        },
        {
          id: "master",
          label: "Không gian ở gia đình yên tĩnh tầng lầu",
          src: UNIT_GALLERIES["1007"][2],
          hint: "Tầng sinh hoạt tách biệt ngập ánh sáng qua dãy cửa kính mặt tiền",
        },
      ],
    ),
  },
  {
    id: "set-std-townhouse-atrium",
    unitCode: "NP-ATRIUM-3F",
    name: "Nhà phố hiện đại giếng trời & Lam gỗ chắn nắng",
    propertyType: "nha-pho",
    bedrooms: 4,
    bathrooms: 4,
    typicalAreaM2: 165,
    priceFromLabel: "Từ 5,6 tỷ",
    designStyle: "Tropical Minimalist Skylight Atrium & Floating Oak Stair",
    lightingMood: "Nắng tự nhiên xuyên giếng trời giữa nhà",
    materialSpecs: [
      "Giếng trời trung tâm mái kính lấy sáng & đối lưu gió tự nhiên",
      "Mặt đứng hệ lam gỗ ngoài trời giảm bức xạ nhiệt hướng Tây",
      "Cầu thang gỗ sồi bậc bay kết hợp tiểu cảnh khô dưới gầm thang",
      "Sân trước đỗ ô tô & sân sau thông thoáng khu bếp ăn",
    ],
    images: [
      ...UNIT_GALLERIES["1012"],
      UNIT_GALLERIES["1010"][1],
    ],
    videoUrl: UNIT_VIDEO_TOURS["1012"],
    tourScenes: buildCohesiveSetTour(
      UNIT_PANORAMAS["1012"],
      "Toàn cảnh 360° Nhà phố hiện đại giếng trời trung tâm",
      "Kiến trúc nhà ống Việt Nam thế hệ mới thoáng sáng mọi phòng nhờ trục giếng trời xanh",
      [
        {
          id: "exterior",
          label: "Mặt tiền tối giản kết hợp bồn cây ban công",
          src: UNIT_GALLERIES["1012"][0],
          hint: "Hệ lam và cây xanh mặt đứng che nắng mưa bền vững",
        },
        {
          id: "living",
          label: "Không gian thông tầng & Giếng trời cây xanh",
          src: UNIT_GALLERIES["1012"][1],
          hint: "Vườn cây dưới mái kính kết nối phòng khách, cầu thang bay và phòng ăn",
        },
        {
          id: "master",
          label: "Phòng ngủ tầng lầu đón gió đối lưu",
          src: UNIT_GALLERIES["1012"][2],
          hint: "Phòng ngủ tông kem – gỗ sồi sáng mở cửa kính lớn ra ban công",
        },
      ],
    ),
  },
  {
    id: "set-std-resort-villa",
    unitCode: "BT-RESORT-POOL",
    name: "Biệt thự nghỉ dưỡng ven sông – biển hồ bơi riêng",
    propertyType: "biet-thu",
    bedrooms: 5,
    bathrooms: 6,
    typicalAreaM2: 480,
    priceFromLabel: "Từ 38,0 tỷ",
    designStyle: "Tropical Resort Teak Pavilion & Saltwater Infinity Pool",
    lightingMood: "Hoàng hôn nhiệt đới phản chiếu mặt hồ bơi tràn bờ",
    materialSpecs: [
      "Trần & hiên gỗ Teak tự nhiên cao thông tầng 6m",
      "Hồ bơi muối khoáng tràn bờ nối liền sân vườn nhiệt đới",
      "Hệ cửa kính lùa mở góc 90 độ xoá nhoà trong – ngoài",
      "Master Suite tích hợp tủ áo Walk-in & phòng tắm Spa ngoài trời",
    ],
    images: [
      ...UNIT_GALLERIES["1004"],
      UNIT_GALLERIES["3002"][0],
    ],
    videoUrl: VIDEO_TOURS.tourVilla,
    tourScenes: PANORAMA_SCENES.villa,
  },
  {
    id: "set-std-grade-ab-office",
    unitCode: "VP-GRADE-AB",
    name: "Văn phòng hạng A/B Biophilic & Phòng họp kính cách âm",
    propertyType: "van-phong",
    bedrooms: 0,
    bathrooms: 2,
    typicalAreaM2: 150,
    priceFromLabel: "Từ 75 triệu/tháng",
    designStyle: "Biophilic Corporate Curtain-Wall & Acoustic Glass",
    lightingMood: "Ánh sáng tự nhiên tiêu chuẩn 500 lux không chói lóa",
    materialSpecs: [
      "Mặt dựng kính hộp Low-E toàn chiều cao nhìn xuống trục phố xanh",
      "Sàn nâng kỹ thuật đi dây mạng âm & thảm viên tiêu âm",
      "Phòng họp kính đôi cách âm 42dB cho 12–16 thành viên",
      "Điều hoà trung tâm Chiller, nguồn điện dự phòng 100% & Pantry Lounge",
    ],
    images: [
      ...UNIT_GALLERIES["1011"],
      IMAGES.office,
    ],
    videoUrl: UNIT_VIDEO_TOURS["1011"],
    tourScenes: buildCohesiveSetTour(
      ARCHETYPE_PANORAMAS.office,
      "Toàn cảnh 360° Sàn văn phòng hạng A/B Biophilic",
      "Không gian làm việc mở công nghệ cao kết nối sảnh lễ tân, dãy workstation & phòng họp kính",
      [
        {
          id: "facade",
          label: "Mặt kính toàn chiều cao Sàn văn phòng Võ Văn Tần",
          src: UNIT_GALLERIES["1011"][0],
          hint: "Tầm nhìn thoáng xuống vòm cây cổ thụ tạo cảm hứng sáng tạo",
        },
        {
          id: "workspace",
          label: "Không gian làm việc mở Open-Space 25 nhân sự",
          src: UNIT_GALLERIES["1011"][1],
          hint: "Cụm bàn ergonomic tích hợp ổ cắm âm sàn và đèn Linear LED chống mỏi mắt",
        },
        {
          id: "boardroom",
          label: "Phòng họp kính 12 chỗ & Khu Pantry Lounge",
          src: UNIT_GALLERIES["1011"][2],
          hint: "Vách kính cách âm tiêu chuẩn doanh nghiệp liền kề quầy cà phê nội bộ",
        },
      ],
    ),
  },
  {
    id: "set-std-land-parcel",
    unitCode: "DN-1-500-PLOT",
    name: "Đất nền quy hoạch 1/500 Điện âm & Mặt tiền đường 10m5",
    propertyType: "dat-nen",
    bedrooms: 0,
    bathrooms: 0,
    typicalAreaM2: 100,
    priceFromLabel: "Từ 6,2 tỷ",
    designStyle: "Quy hoạch Đô thị Đồng bộ 1/500 Điện âm & Vỉa hè Granite",
    lightingMood: "Thực địa ban ngày quang đãng ven trục cảnh quan sông",
    materialSpecs: [
      "Lô đất vuông vức 5m × 20m đã cắm mốc toạ độ VN-2000",
      "Mặt tiền đường nhựa 10m5 hai làn xe & vỉa hè Granite 3m",
      "Hạ tầng điện âm, cấp thoát nước & cáp quang ngầm 100%",
      "Sổ hồng riêng từng nền xây dựng tự do theo chỉ giới quy hoạch",
    ],
    images: [
      ...UNIT_GALLERIES["3003"],
      IMAGES.landPlot,
    ],
    videoUrl: UNIT_VIDEO_TOURS["3003"],
    tourScenes: [
      {
        roomId: "riverfront",
        label: "Thực địa mặt tiền lô đất ven sông Hàn",
        src: UNIT_GALLERIES["3003"][0],
        hint: "Thửa đất 100m² bằng phẳng vuông vức sát tuyến dạo bộ bờ sông",
        hotspots: portalHotspots(1, "Hạ tầng đại lộ 10m5", 2, "Trục cảnh quan quy hoạch"),
      },
      {
        roomId: "boulevard",
        label: "Hạ tầng đại lộ 10m5 & Vỉa hè điện âm",
        src: UNIT_GALLERIES["3003"][1],
        hint: "Đường nhựa 10m5 hoàn chỉnh cây xanh, chiếu sáng và tủ kỹ thuật ngầm",
        hotspots: portalHotspots(2, "Trục cảnh quan quy hoạch", 0, "Mặt tiền lô đất"),
      },
      {
        roomId: "masterplan",
        label: "Trục cảnh quan khu đô thị & Kết nối cầu",
        src: UNIT_GALLERIES["3003"][2],
        hint: "Quy hoạch ô bàn cờ đồng bộ kết nối thẳng trung tâm hành chính",
        hotspots: portalHotspots(0, "Mặt tiền lô đất", 1, "Hạ tầng đại lộ 10m5"),
      },
    ],
  },
];

/** Toàn bộ 20 bộ Property Image Set chuẩn hoá (15 bộ cấp dự án + 5 bộ phân khúc độc lập) */
export const PROPERTY_IMAGE_SETS: PropertyImageSet[] = [
  ...Object.values(PROJECT_UNIT_SETS).flat(),
  ...STANDALONE_PROPERTY_SETS,
];

const SET_BY_ID = new Map<string, PropertyImageSet>(
  PROPERTY_IMAGE_SETS.map((s) => [s.id, s]),
);

const LISTING_SET_ID_MAP: Record<string, string> = {
  "1001": "set-mtp-2br-corner",
  "1002": "set-mtp-penthouse",
  "1003": "set-mtp-1br",
  "1004": "set-std-resort-villa",
  "1005": "set-mtd-3br-nordic",
  "1006": "set-vcp-3br-park",
  "1007": "set-std-shophouse",
  "1008": "set-vcp-2br-landmark",
  "1009": "set-vcp-1br",
  "1010": "set-std-townhouse-atrium",
  "1011": "set-std-grade-ab-office",
  "1012": "set-std-townhouse-atrium",
  "2001": "set-stl-villa-indochine",
  "2002": "set-stl-2br-lake",
  "2003": "set-stl-3br-diplomat",
  "2004": "set-std-shophouse",
  "2005": "set-mtd-2br",
  "2006": "set-std-shophouse",
  "2007": "set-mtd-1br",
  "3001": "set-scr-2br-ocean",
  "3002": "set-std-resort-villa",
  "3003": "set-std-land-parcel",
  "3004": "set-scr-1br-river",
};

/**
 * Lấy danh sách 3 bộ Property Image Set điển hình của một dự án theo `projectSlug`.
 */
export function getProjectUnitSets(projectSlug: string): PropertyImageSet[] {
  return PROJECT_UNIT_SETS[projectSlug] ?? [];
}

/**
 * Lấy bộ Property Image Set chuẩn tương ứng với mã tin đăng `listingId`.
 */
export function getListingPropertySet(listingId: string): PropertyImageSet | undefined {
  const setId = LISTING_SET_ID_MAP[listingId];
  return setId ? SET_BY_ID.get(setId) : undefined;
}

/**
 * Lấy danh sách các bộ Property Image Set theo loại hình bất động sản (`can-ho`, `nha-pho`, `biet-thu`, `van-phong`, `dat-nen`).
 */
export function getPropertySetsByType(propertyType: PropertyType): PropertyImageSet[] {
  return PROPERTY_IMAGE_SETS.filter((s) => s.propertyType === propertyType);
}
