import { formatPrice, PROPERTY_TYPE_LABEL } from "./format";
import type { PropertyType, TransactionType } from "./types";
import { normalizeText } from "./utils";
import { estimatePropertyValue } from "./valuation";

export interface ComplianceInput {
  title: string;
  description: string;
  priceVnd: number;
  area: number;
  transaction: TransactionType;
  propertyType: PropertyType;
  citySlug: string;
  districtSlug: string;
  photoCount: number;
}

export interface ComplianceReport {
  score: number;
  warnings: string[];
  priceVerdict?: {
    level: "ok" | "high" | "low";
    message: string;
    suggestedPriceVnd: number;
  };
}

export interface AutoModerationResult {
  moderationStatus: "draft" | "pending" | "active";
  verified: boolean;
  complianceScore: number;
  matchedBannedKeywords: string[];
  reason?: string;
}

/**
 * Kiểm tra tự động chất lượng tin đăng, phát hiện từ ngữ vi phạm / nhồi SĐT
 * và đối chiếu mức giá rao với mặt bằng AVM khu vực.
 */
export function checkListingCompliance(input: ComplianceInput): ComplianceReport {
  const warnings: string[] = [];
  let score = 45;

  const combined = `${input.title} ${input.description}`.trim();
  const norm = normalizeText(combined);

  if (input.title.trim().length >= 20) score += 12;
  if (input.description.trim().length >= 80) score += 18;
  if (input.photoCount >= 3) score += 15;
  else if (input.photoCount >= 1) score += 8;

  if (/\b0\d(?:[\s.-]?\d){8,9}\b/.test(combined)) {
    warnings.push("Không nên chèn số điện thoại trực tiếp vào tiêu đề/mô tả — hệ thống đã có nút hiện số chống spam.");
    score -= 10;
  }

  if (/\b(cam ket loi nhuan|sinh loi 100%|chac chan tang gia|cat lo gap)\b/.test(norm)) {
    warnings.push("Nội dung chứa cụm từ phóng đại có thể bị từ chối kiểm duyệt theo chính sách quảng cáo BĐS.");
    score -= 12;
  }

  const letters = input.title.replace(/[^a-zA-ZÀ-ỹ]/g, "");
  if (letters.length >= 12 && letters === letters.toUpperCase()) {
    warnings.push("Tránh viết IN HOA toàn bộ tiêu đề để tăng độ tin cậy và thứ hạng SEO.");
    score -= 8;
  }

  let priceVerdict: ComplianceReport["priceVerdict"];
  if (input.transaction === "ban" && input.priceVnd > 0 && input.area >= 15) {
    const avm = estimatePropertyValue({
      citySlug: input.citySlug,
      districtSlug: input.districtSlug,
      propertyType: input.propertyType,
      area: input.area,
      bedrooms: 2,
      legal: "so-hong",
      furnished: false,
      viewPremium: "none",
    });
    const diffPct = Math.round(((input.priceVnd - avm.estimateVnd) / avm.estimateVnd) * 100);
    if (Math.abs(diffPct) <= 15) {
      score += 10;
      priceVerdict = {
        level: "ok",
        message: `Mức giá hợp lý so với mặt bằng ${avm.districtLabel} (AI ước tính ~${formatPrice(avm.estimateVnd)}).`,
        suggestedPriceVnd: avm.estimateVnd,
      };
    } else if (diffPct > 15) {
      priceVerdict = {
        level: "high",
        message: `Giá rao cao hơn ước tính thị trường khoảng ${diffPct}% (~${formatPrice(avm.estimateVnd)}). Nên bổ sung ưu điểm nội thất/view.`,
        suggestedPriceVnd: avm.estimateVnd,
      };
    } else {
      score += 8;
      priceVerdict = {
        level: "low",
        message: `Giá rao thấp hơn mặt bằng ${Math.abs(diffPct)}% (~${formatPrice(avm.estimateVnd)}) — rất dễ thu hút khách xem nhà.`,
        suggestedPriceVnd: avm.estimateVnd,
      };
    }
  }

  return {
    score: Math.max(10, Math.min(100, score)),
    warnings,
    priceVerdict,
  };
}

/**
 * Áp dụng cấu hình kiểm duyệt sàn (từ khoá cấm & ngưỡng điểm AI tự duyệt)
 * để quyết định trạng thái hiển thị ban đầu của tin đăng.
 */
export function evaluateAutoModeration(
  input: ComplianceInput,
  settings: { bannedKeywords: string[]; autoApproveMinScore: number },
  saveAsDraft?: boolean,
): AutoModerationResult {
  const compliance = checkListingCompliance(input);
  const normalizedContent = normalizeText(`${input.title} ${input.description}`);

  const matchedSet = new Set<string>();
  for (const rawKw of settings.bannedKeywords ?? []) {
    const trimmed = rawKw.trim();
    if (!trimmed) continue;
    const normKw = normalizeText(trimmed);
    if (normKw && normalizedContent.includes(normKw)) {
      matchedSet.add(trimmed);
    }
  }
  const matchedBannedKeywords = Array.from(matchedSet);

  if (saveAsDraft) {
    return {
      moderationStatus: "draft",
      verified: false,
      complianceScore: compliance.score,
      matchedBannedKeywords,
    };
  }

  if (matchedBannedKeywords.length > 0) {
    return {
      moderationStatus: "pending",
      verified: false,
      complianceScore: compliance.score,
      matchedBannedKeywords,
      reason: `Chứa từ khoá cần kiểm duyệt: ${matchedBannedKeywords.join(", ")}`,
    };
  }

  if (compliance.score >= settings.autoApproveMinScore) {
    return {
      moderationStatus: "active",
      verified: true,
      complianceScore: compliance.score,
      matchedBannedKeywords,
    };
  }

  return {
    moderationStatus: "pending",
    verified: false,
    complianceScore: compliance.score,
    matchedBannedKeywords,
  };
}

export function suggestListingTitle(input: {
  transaction: TransactionType;
  propertyType: PropertyType;
  bedrooms: number;
  area: number;
  districtName: string;
  amenities: string[];
}): string {
  const prefix = input.transaction === "ban" ? "Bán" : "Cho thuê";
  const type = PROPERTY_TYPE_LABEL[input.propertyType].toLowerCase();
  const bed = input.bedrooms > 0 ? ` ${input.bedrooms}PN` : "";
  const area = input.area > 0 ? ` ${input.area}m²` : "";
  const highlight = input.amenities[0] ? `, ${input.amenities[0].toLowerCase()}` : ", pháp lý chuẩn";
  return `${prefix} ${type}${bed}${area} tại ${input.districtName}${highlight}`;
}

export function isSafeLocalMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return false;
  }

  if (
    trimmed.startsWith("/api/media/") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/images/")
  ) {
    return !trimmed.includes("://");
  }

  const s3PublicRaw = process.env.S3_PUBLIC_URL?.trim().replace(/\/+$/, "");
  const s3EndpointRaw = process.env.S3_ENDPOINT?.trim().replace(/\/+$/, "");
  const s3BucketRaw = process.env.S3_BUCKET?.trim().replace(/^\/+|\/+$/g, "");
  const s3PublicUrl =
    s3PublicRaw || (s3EndpointRaw && s3BucketRaw ? `${s3EndpointRaw}/${s3BucketRaw}` : undefined);

  if (s3PublicUrl && trimmed.startsWith(`${s3PublicUrl}/`)) {
    try {
      const base = new URL(s3PublicUrl);
      if (base.protocol !== "https:" && base.protocol !== "http:") {
        return false;
      }
      const target = new URL(trimmed);
      const basePrefix = base.pathname.replace(/\/+$/, "");
      return (
        target.origin === base.origin &&
        target.pathname.startsWith(`${basePrefix}/`)
      );
    } catch {
      return false;
    }
  }

  return false;
}

export function parseUploadedMediaFormData(formData: FormData): {
  urls: string[];
  hashes: Array<{ url: string; pHash: string }>;
} {
  const rawUrls = String(formData.get("uploadedUrls") ?? "").trim();
  let candidateUrls: unknown[] = [];

  if (rawUrls) {
    if (rawUrls.startsWith("[")) {
      try {
        const parsed = JSON.parse(rawUrls);
        if (Array.isArray(parsed)) candidateUrls = parsed;
      } catch {
        candidateUrls = [];
      }
    } else {
      candidateUrls = rawUrls.split(",");
    }
  }

  const urlSet = new Set<string>();
  for (const item of candidateUrls) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (isSafeLocalMediaUrl(trimmed)) {
      urlSet.add(trimmed);
    }
  }
  const urls = Array.from(urlSet).slice(0, 24);

  const hashes: Array<{ url: string; pHash: string }> = [];
  const rawHashes = String(formData.get("uploadedHashes") ?? "").trim();
  if (rawHashes) {
    try {
      const parsed: unknown = JSON.parse(rawHashes);
      if (Array.isArray(parsed)) {
        parsed.forEach((item, idx) => {
          if (typeof item === "string" && item.trim()) {
            const pairedUrl = urls[idx] ?? urls[0] ?? "";
            if (isSafeLocalMediaUrl(pairedUrl)) {
              hashes.push({ pHash: item.trim().toLowerCase(), url: pairedUrl });
            }
          } else if (typeof item === "object" && item !== null) {
            const rec = item as Record<string, unknown>;
            const pHash = typeof rec.pHash === "string" ? rec.pHash.trim().toLowerCase() : "";
            const url = typeof rec.url === "string" ? rec.url.trim() : (urls[idx] ?? "");
            if (pHash && isSafeLocalMediaUrl(url)) {
              hashes.push({ pHash, url });
            }
          }
        });
      } else if (typeof parsed === "object" && parsed !== null) {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v !== "string" || !v.trim() || !k.trim()) continue;
          if (isSafeLocalMediaUrl(k)) {
            hashes.push({ url: k.trim(), pHash: v.trim().toLowerCase() });
          } else if (isSafeLocalMediaUrl(v)) {
            hashes.push({ pHash: k.trim().toLowerCase(), url: v.trim() });
          }
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  return { urls, hashes };
}
