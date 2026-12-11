import { getDistrict } from "./data/locations";
import { formatListingPrice } from "./format";
import { sendTransactionalEmail } from "./integrations/email-provider";
import { hasStructure, interpretQuery } from "./nl-search";
import { pushNotification, type StoreData } from "./store";
import type { Listing, PropertyType, SearchFilters, TransactionType } from "./types";
import { normalizeText } from "./utils";

const SALE_PRICE_THRESHOLD = 300_000_000;
const VALID_TRANSACTIONS = new Set<TransactionType>(["ban", "thue"]);
const VALID_PROPERTY_TYPES = new Set<PropertyType>([
  "can-ho",
  "nha-pho",
  "biet-thu",
  "dat-nen",
  "van-phong",
]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parsePositiveNumber(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function stripEmpty(f: SearchFilters): SearchFilters {
  return Object.fromEntries(
    Object.entries(f).filter(([, v]) => v !== undefined && v !== "" && v !== null),
  ) as SearchFilters;
}

function listingHaystack(listing: Listing): string {
  return normalizeText(
    [
      listing.title,
      listing.description,
      listing.address,
      listing.ward,
      listing.district,
      listing.city,
      listing.project ?? "",
      ...listing.amenities,
    ].join(" "),
  );
}

/**
 * Kiểm tra xem một tin đăng BĐS có khớp với đường dẫn bộ lọc đã lưu (`/tim-kiem?...`) hay không.
 * Hỗ trợ đầy đủ truy vấn ngôn ngữ tự nhiên `q` (qua `interpretQuery`) kết hợp các tham số tường minh
 * (`transaction`, `propertyType`, `city`, `district`, `price`, `area`, `bedrooms`, `kw`).
 */
export function matchesSavedSearchHref(listing: Listing, href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;

  let url: URL;
  try {
    url = new URL(trimmed, "https://ancu.local");
  } catch {
    return false;
  }

  const sp = url.searchParams;
  const q = sp.get("q")?.trim() || undefined;
  const rawTx = sp.get("transaction")?.trim();
  const transaction =
    rawTx && VALID_TRANSACTIONS.has(rawTx as TransactionType)
      ? (rawTx as TransactionType)
      : undefined;

  const rawType = sp.get("propertyType")?.trim();
  const propertyType =
    rawType && VALID_PROPERTY_TYPES.has(rawType as PropertyType)
      ? (rawType as PropertyType)
      : undefined;

  const district = sp.get("district")?.trim() || undefined;
  const city = sp.get("city")?.trim() || getDistrict(district)?.city.slug || undefined;

  const priceRange = sp.get("price")?.trim() ?? "";
  const [rawMinP, rawMaxP] = priceRange ? priceRange.split("-") : [undefined, undefined];
  const minPrice = parsePositiveNumber(rawMinP) ?? parsePositiveNumber(sp.get("minPrice"));
  const maxPrice = parsePositiveNumber(rawMaxP) ?? parsePositiveNumber(sp.get("maxPrice"));

  const areaRange = sp.get("area")?.trim() ?? "";
  const [rawMinA, rawMaxA] = areaRange ? areaRange.split("-") : [undefined, undefined];
  const minArea = parsePositiveNumber(rawMinA) ?? parsePositiveNumber(sp.get("minArea"));
  const maxArea = parsePositiveNumber(rawMaxA) ?? parsePositiveNumber(sp.get("maxArea"));

  const bedrooms = parsePositiveNumber(sp.get("bedrooms"));
  const rawKw = sp.get("kw")?.trim();
  const explicitKeywords = rawKw
    ? rawKw
        .split(",")
        .map((k) => normalizeText(k))
        .filter(Boolean)
    : undefined;

  const explicit: SearchFilters = {
    transaction,
    propertyType,
    city,
    district,
    minPrice,
    maxPrice,
    minArea,
    maxArea,
    bedrooms,
    keywords: explicitKeywords,
  };

  let filters: SearchFilters = explicit;
  let freeTextTokens: string[] = [];

  if (q) {
    const parsed = interpretQuery(q);
    if (hasStructure(parsed)) {
      filters = { ...parsed, ...stripEmpty(explicit) };
    } else {
      freeTextTokens = normalizeText(q)
        .split(/\s+/)
        .filter((token) => token.length >= 2);
    }
  }

  const impliedTx: TransactionType | undefined =
    filters.transaction ??
    ((filters.minPrice ?? 0) >= SALE_PRICE_THRESHOLD ||
    (filters.maxPrice ?? 0) >= SALE_PRICE_THRESHOLD
      ? "ban"
      : filters.maxPrice
        ? "thue"
        : undefined);

  if (impliedTx && listing.transaction !== impliedTx) return false;
  if (filters.propertyType && listing.propertyType !== filters.propertyType) return false;
  if (filters.city && listing.citySlug !== filters.city) return false;
  if (filters.district && listing.districtSlug !== filters.district) return false;
  if (filters.minPrice && listing.price < filters.minPrice) return false;
  if (filters.maxPrice && listing.price > filters.maxPrice) return false;
  if (filters.minArea && listing.area < filters.minArea) return false;
  if (filters.maxArea && listing.area > filters.maxArea) return false;
  if (filters.bedrooms && listing.bedrooms < filters.bedrooms) return false;

  const needsHaystack =
    freeTextTokens.length > 0 || (filters.keywords !== undefined && filters.keywords.length > 0);
  if (needsHaystack) {
    const haystack = listingHaystack(listing);
    if (freeTextTokens.length > 0 && !freeTextTokens.every((t) => haystack.includes(t))) {
      return false;
    }
    if (
      filters.keywords &&
      filters.keywords.length > 0 &&
      !filters.keywords.every((k) => haystack.includes(normalizeText(k)))
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Quét toàn bộ bộ lọc tìm kiếm đã lưu (`savedSearches` bật `alert: true`) khi có tin mới duyệt `active`.
 * Đẩy thông báo vào Chuông (tránh trùng lặp theo cặp user + listing) và gửi email không chặn luồng.
 */
export function dispatchSavedSearchAlerts(
  store: StoreData,
  listing: Listing,
): { notifiedUsers: string[] } {
  const notifiedUsers: string[] = [];
  const targetHref = `/bat-dong-san/${listing.slug}`;
  const priceLabel = formatListingPrice(listing);
  const syncedEntries = Object.entries(store.userSyncedData ?? {});

  for (const [userId, synced] of syncedEntries) {
    const savedSearches = synced?.savedSearches ?? [];
    if (savedSearches.length === 0) continue;

    // Tránh gửi trùng thông báo cho cùng một người dùng và cùng một tin đăng
    const alreadyNotified = (store.notifications ?? []).some(
      (n) => n.userId === userId && n.kind === "system" && n.href === targetHref,
    );
    if (alreadyNotified) continue;

    const matchedSearch = savedSearches.find(
      (s) => s.alert === true && matchesSavedSearchHref(listing, s.href),
    );
    if (!matchedSearch) continue;

    const title = `Tin mới khớp "${matchedSearch.label}"`;
    const body = `${listing.title} – ${priceLabel}`;

    const pushed = pushNotification(store, {
      userId,
      kind: "system",
      title,
      body,
      href: targetHref,
    });
    if (!pushed) continue;

    notifiedUsers.push(userId);

    const recipient = (store.users ?? []).find((u) => u.id === userId);
    if (recipient?.email) {
      const safeName = escapeHtml(recipient.name);
      const safeSearchLabel = escapeHtml(matchedSearch.label);
      const safeListingTitle = escapeHtml(listing.title);
      const safePrice = escapeHtml(priceLabel);
      const safeLocation = escapeHtml(`${listing.district}, ${listing.city}`);

      void sendTransactionalEmail({
        to: recipient.email,
        subject: `[AnCư] ${title}`,
        html: `
          <div style="font-family:sans-serif;line-height:1.6;color:#111827">
            <h2>Tin bất động sản mới khớp bộ lọc của bạn</h2>
            <p>Xin chào <strong>${safeName}</strong>,</p>
            <p>AnCư vừa duyệt tin đăng mới phù hợp với bộ lọc đã lưu <strong>"${safeSearchLabel}"</strong>:</p>
            <ul>
              <li><strong>Tin đăng:</strong> ${safeListingTitle}</li>
              <li><strong>Mức giá:</strong> ${safePrice}</li>
              <li><strong>Khu vực:</strong> ${safeLocation}</li>
              <li><strong>Diện tích:</strong> ${listing.area} m²</li>
            </ul>
            <p>Truy cập AnCư để xem chi tiết và đặt lịch xem nhà sớm nhất.</p>
            <p>Trân trọng,<br/>Đội ngũ AnCư PropTech</p>
          </div>
        `.trim(),
        text: `Xin chào ${recipient.name}, có tin mới khớp "${matchedSearch.label}": ${listing.title} – ${priceLabel} (${listing.district}, ${listing.city}).`,
      }).catch(() => {});
    }
  }

  return { notifiedUsers };
}

/**
 * Thông báo giảm giá tự động tới người dùng đang theo dõi giá (`priceWatches`) của tin đăng.
 * Tôn trọng cài đặt `notificationPrefs.priceDrop` thông qua `pushNotification` và gửi email không chặn luồng.
 */
export function dispatchPriceDropAlerts(
  store: StoreData,
  listing: Listing,
  oldPrice: number,
  newPrice: number,
): { notifiedUsers: string[]; dropPercent: number } {
  if (
    !Number.isFinite(oldPrice) ||
    !Number.isFinite(newPrice) ||
    oldPrice <= 0 ||
    newPrice <= 0 ||
    newPrice >= oldPrice
  ) {
    return { notifiedUsers: [], dropPercent: 0 };
  }

  const dropPercent = Math.round(((oldPrice - newPrice) / oldPrice) * 1000) / 10;
  const dropPercentLabel = String(dropPercent).replace(".", ",");
  const oldPriceLabel = formatListingPrice({ price: oldPrice, transaction: listing.transaction });
  const newPriceLabel = formatListingPrice({ price: newPrice, transaction: listing.transaction });
  const targetHref = `/bat-dong-san/${listing.slug}`;

  const notifiedUsers: string[] = [];
  const syncedEntries = Object.entries(store.userSyncedData ?? {});

  for (const [userId, synced] of syncedEntries) {
    if (!Array.isArray(synced?.priceWatches) || !synced.priceWatches.includes(listing.id)) {
      continue;
    }

    const title = `Giảm giá ${dropPercentLabel}%: ${listing.title}`;
    const body = `Giá vừa giảm từ ${oldPriceLabel} xuống ${newPriceLabel} tại ${listing.district}, ${listing.city}.`;

    const pushed = pushNotification(store, {
      userId,
      kind: "price",
      title,
      body,
      href: targetHref,
    });
    if (!pushed) continue;

    notifiedUsers.push(userId);

    const recipient = (store.users ?? []).find((u) => u.id === userId);
    if (recipient?.email) {
      const safeName = escapeHtml(recipient.name);
      const safeTitle = escapeHtml(listing.title);
      const safeOld = escapeHtml(oldPriceLabel);
      const safeNew = escapeHtml(newPriceLabel);
      const safeLocation = escapeHtml(`${listing.district}, ${listing.city}`);

      void sendTransactionalEmail({
        to: recipient.email,
        subject: `[AnCư] ${title}`,
        html: `
          <div style="font-family:sans-serif;line-height:1.6;color:#111827">
            <h2>Cảnh báo giảm giá bất động sản (-${dropPercentLabel}%)</h2>
            <p>Xin chào <strong>${safeName}</strong>,</p>
            <p>Bất động sản bạn đang theo dõi vừa được chủ tin điều chỉnh giảm giá:</p>
            <ul>
              <li><strong>Tin đăng:</strong> ${safeTitle}</li>
              <li><strong>Giá cũ:</strong> <span style="text-decoration:line-through">${safeOld}</span></li>
              <li><strong>Giá mới:</strong> <strong>${safeNew}</strong> (giảm ${dropPercentLabel}%)</li>
              <li><strong>Khu vực:</strong> ${safeLocation}</li>
            </ul>
            <p>Hãy liên hệ môi giới hoặc đặt lịch xem nhà ngay để không bỏ lỡ mức giá tốt.</p>
            <p>Trân trọng,<br/>Đội ngũ AnCư PropTech</p>
          </div>
        `.trim(),
        text: `Xin chào ${recipient.name}, tin "${listing.title}" vừa giảm ${dropPercentLabel}% từ ${oldPriceLabel} xuống ${newPriceLabel}.`,
      }).catch(() => {});
    }
  }

  return { notifiedUsers, dropPercent };
}
