/* eslint-disable @next/next/no-img-element */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatListingPrice, formatPricePerM2, LEGAL_LABEL, PROPERTY_TYPE_LABEL } from "@/lib/format";
import { getAllListingSlugs, getListingBySlug } from "@/lib/queries";

export const alt = "AnCư – Bất động sản xác thực";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function loadFont(file: string): Promise<ArrayBuffer | null> {
  try {
    const buf = await readFile(join(process.cwd(), "public", "vendor", "fonts", file));
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
}

async function loadLocalCoverDataUri(publicPath?: string): Promise<string | null> {
  if (!publicPath || !publicPath.startsWith("/")) return null;
  try {
    const filePath = join(process.cwd(), "public", publicPath.slice(1));
    const buf = await readFile(filePath);
    const ext = publicPath.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    return `data:${ext};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function generateStaticParams() {
  const slugs = await getAllListingSlugs();
  if (slugs.length === 0) return [{ slug: "__placeholder__" }];
  return slugs.map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);

  const [vnBold, vnReg, latBold, latReg, coverUri] = await Promise.all([
    loadFont("be-vietnam-pro-vietnamese-700-normal.woff"),
    loadFont("be-vietnam-pro-vietnamese-400-normal.woff"),
    loadFont("be-vietnam-pro-latin-700-normal.woff"),
    loadFont("be-vietnam-pro-latin-400-normal.woff"),
    loadLocalCoverDataUri(listing?.images[0]),
  ]);

  const fonts: { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }[] = [];
  if (vnReg) fonts.push({ name: "BeVietnamVN", data: vnReg, weight: 400, style: "normal" });
  if (vnBold) fonts.push({ name: "BeVietnamVN", data: vnBold, weight: 700, style: "normal" });
  if (latReg) fonts.push({ name: "BeVietnamLat", data: latReg, weight: 400, style: "normal" });
  if (latBold) fonts.push({ name: "BeVietnamLat", data: latBold, weight: 700, style: "normal" });

  const price = listing ? formatListingPrice(listing) : "AnCư 2026";
  const perM2 = listing ? formatPricePerM2(listing) : null;
  const title = listing?.title ?? "Nền tảng bất động sản AI-first Việt Nam";
  const location = listing ? `${listing.district}, ${listing.city}` : "TP.HCM · Hà Nội · Đà Nẵng";
  const specs = listing
    ? [
        `${listing.area} m²`,
        listing.bedrooms > 0 ? `${listing.bedrooms} PN` : null,
        listing.direction ? `Hướng ${listing.direction}` : null,
        LEGAL_LABEL[listing.legal],
      ].filter(Boolean)
    : ["Định giá AI", "Tour 360°", "Pháp lý minh bạch"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0b1915",
          color: "#f8fafc",
          fontFamily: "BeVietnamVN, BeVietnamLat, sans-serif",
          position: "relative",
        }}
      >
        {/* Nửa trái: Thông tin nổi bật */}
        <div
          style={{
            width: coverUri ? "60%" : "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "48px 44px",
            background: "linear-gradient(135deg, #071913 0%, #0d2e23 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: "#10b981",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  fontWeight: 700,
                  color: "#ffffff",
                }}
              >
                A
              </div>
              <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.5 }}>AnCư</span>
            </div>
            {listing && (
              <div
                style={{
                  display: "flex",
                  background: "rgba(16, 185, 129, 0.2)",
                  border: "1px solid rgba(16, 185, 129, 0.45)",
                  color: "#6ee7b7",
                  borderRadius: 999,
                  padding: "6px 16px",
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                {PROPERTY_TYPE_LABEL[listing.propertyType]}
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
              <span style={{ fontSize: 52, fontWeight: 700, color: "#34d399", lineHeight: 1.05 }}>{price}</span>
              {perM2 && <span style={{ fontSize: 20, color: "#a7f3d0" }}>{perM2}</span>}
            </div>
            <div
              style={{
                fontSize: 30,
                fontWeight: 700,
                lineHeight: 1.28,
                color: "#ffffff",
                display: "flex",
              }}
            >
              {title.length > 78 ? `${title.slice(0, 75)}…` : title}
            </div>
            <div style={{ fontSize: 20, color: "#cbd5e1", display: "flex" }}>{location}</div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {specs.map((item) => (
              <div
                key={item}
                style={{
                  display: "flex",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  borderRadius: 999,
                  padding: "8px 16px",
                  fontSize: 16,
                  color: "#e2e8f0",
                }}
              >
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* Nửa phải: Ảnh thật của bất động sản */}
        {coverUri && (
          <div style={{ width: "40%", height: "100%", display: "flex", position: "relative" }}>
            <img
              src={coverUri}
              alt={title}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        )}
      </div>
    ),
    { ...size, fonts },
  );
}
