export type TransactionType = "ban" | "thue";

export type PropertyType = "can-ho" | "nha-pho" | "biet-thu" | "dat-nen" | "van-phong";

export type LegalStatus = "so-hong" | "hdmb" | "dang-cho-so";

export type Direction =
  | "Đông"
  | "Tây"
  | "Nam"
  | "Bắc"
  | "Đông Nam"
  | "Đông Bắc"
  | "Tây Nam"
  | "Tây Bắc";

export interface Agent {
  id: string;
  name: string;
  phone: string;
  company?: string;
  verified: boolean;
  /** Chứng chỉ hành nghề môi giới (Luật KD BĐS 2023) */
  licenseNo?: string;
  responseRate: number;
}

export interface LinkedRoomPhoto {
  id: string;
  label: string;
  image: string;
  connectedTo: string[];
  floorPlanRoomIndex?: number;
  yawDeg?: number;
  caption?: string;
}

export interface TourHotspotLink {
  targetIndex: number;
  label: string;
  yaw: number;
  pitch: number;
}

export interface TourScene {
  label: string;
  src: string;
  hint?: string;
  roomId?: string;
  hotspots?: TourHotspotLink[];
}

export interface Listing {
  id: string;
  slug: string;
  title: string;
  description: string;
  transaction: TransactionType;
  propertyType: PropertyType;
  /** Giá bán (VND) hoặc giá thuê theo tháng (VND) */
  price: number;
  /** Diện tích sử dụng (m²) */
  area: number;
  bedrooms: number;
  bathrooms: number;
  floors?: number;
  direction?: Direction;
  legal: LegalStatus;
  furnished: boolean;
  amenities: string[];
  images: string[];
  /** Video walkthrough thực tế (MP4 H.264) */
  videoUrl?: string;
  /** Các không gian cho trình xem Tour 360° tương tác */
  tourScenes?: TourScene[];
  /** Bộ ảnh liên kết từng không gian/phòng trong căn nhà */
  linkedRooms?: LinkedRoomPhoto[];
  /** Ảnh bản vẽ mặt bằng 2D người dùng tải lên (đã chuyển WebP an toàn) */
  blueprintImageUrl?: string;
  /** Hồ sơ kiến trúc 2D/3D trích xuất từ bản vẽ mặt bằng tải lên */
  customBlueprint?: import("./floor-plan").ArchitecturalBlueprint;
  /** Chiều cao thông thuỷ trần/tường dùng để dựng mô hình 3D (m) */
  wallHeightM?: number;
  address: string;
  ward: string;
  district: string;
  districtSlug: string;
  city: string;
  citySlug: string;
  lat: number;
  lng: number;
  /** Góc xoay mặt tiền theo trục đường (°) cho Sa bàn vệ tinh GIS 3D */
  bearingDeg?: number;
  /** Chiều rộng mặt tiền lô đất (m) */
  lotWidthM?: number;
  /** Chiều sâu lô đất (m) */
  lotDepthM?: number;
  project?: string;
  projectSlug?: string;
  agent: Agent;
  tier: "vip" | "standard";
  verified: boolean;
  has3dTour: boolean;
  views: number;
  /** ISO date */
  postedAt: string;
}

export type ProjectStatus = "da-ban-giao" | "dang-ban-giao" | "sap-mo-ban";

export interface ProjectTowerSpec {
  name: string;
  floors: number;
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  developer: string;
  status: ProjectStatus;
  handover: string;
  scale: string;
  /** Đơn giá tham khảo từ (VND/m²) */
  priceFromPerM2: number;
  address: string;
  ward: string;
  district: string;
  districtSlug: string;
  city: string;
  citySlug: string;
  lat: number;
  lng: number;
  /** Góc xoay mặt tiền dự án theo trục đường (°) */
  bearingDeg?: number;
  /** Chiều rộng khu đất dự án (m) */
  lotWidthM?: number;
  /** Chiều sâu khu đất dự án (m) */
  lotDepthM?: number;
  /** Cấu hình các tòa tháp 3D tùy chỉnh từ Admin Studio */
  customTowers?: ProjectTowerSpec[];
  coverImage: string;
  images: string[];
  videoUrl?: string;
  tourScenes?: TourScene[];
  highlights: string[];
  description: string;
}

export type SortOption = "moi-nhat" | "gia-tang" | "gia-giam" | "dien-tich";

export interface SearchFilters {
  q?: string;
  transaction?: TransactionType;
  propertyType?: PropertyType;
  city?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  bedrooms?: number;
  keywords?: string[];
  sort?: SortOption;
}

export interface SearchResult {
  items: Listing[];
  total: number;
  /** Bộ lọc mà "AI" đã hiểu được từ câu tìm kiếm tự nhiên */
  interpreted?: SearchFilters;
}
