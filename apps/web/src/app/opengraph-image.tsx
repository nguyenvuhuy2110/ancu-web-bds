/* eslint-disable @next/next/no-img-element */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { CURRENT_YEAR } from "@/lib/current-time";

export const alt = `AnCư Spatial Realty – Kiến trúc Bất động sản 3D & Định giá AI ${CURRENT_YEAR} · by NguyenVuHuy`;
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

async function loadHeroDataUri(): Promise<string | null> {
  try {
    const buf = await readFile(join(process.cwd(), "public", "images", "listings", "hero-skyline.jpg"));
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

async function loadCrestDataUri(): Promise<string | null> {
  try {
    const buf = await readFile(join(process.cwd(), "public", "images", "icons", "icon-192.png"));
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image() {
  const [vnBold, vnReg, latBold, latReg, heroUri, crestUri] = await Promise.all([
    loadFont("be-vietnam-pro-vietnamese-700-normal.woff"),
    loadFont("be-vietnam-pro-vietnamese-400-normal.woff"),
    loadFont("be-vietnam-pro-latin-700-normal.woff"),
    loadFont("be-vietnam-pro-latin-400-normal.woff"),
    loadHeroDataUri(),
    loadCrestDataUri(),
  ]);

  const fonts: { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }[] = [];
  if (vnReg) fonts.push({ name: "BeVietnamVN", data: vnReg, weight: 400, style: "normal" });
  if (vnBold) fonts.push({ name: "BeVietnamVN", data: vnBold, weight: 700, style: "normal" });
  if (latReg) fonts.push({ name: "BeVietnamLat", data: latReg, weight: 400, style: "normal" });
  if (latBold) fonts.push({ name: "BeVietnamLat", data: latBold, weight: 700, style: "normal" });

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#07090D",
          color: "#F5F2EB",
          fontFamily: "BeVietnamVN, BeVietnamLat, sans-serif",
          position: "relative",
        }}
      >
        {/* Left Architectural Monolith */}
        <div
          style={{
            width: heroUri ? "62%" : "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "50px 48px",
            background: "linear-gradient(140deg, #07090D 0%, #101520 65%, #1A1610 100%)",
            borderRight: "1px solid rgba(217, 174, 98, 0.28)",
          }}
        >
          {/* Top Brand Lockup & Creator Pill */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              {crestUri ? (
                <img src={crestUri} alt="AnCư Crest" width={60} height={60} style={{ width: 60, height: 60 }} />
              ) : (
                <svg width="60" height="60" viewBox="0 0 64 64" fill="none">
                  <rect x="2.2" y="2.2" width="59.6" height="59.6" rx="17" fill="#0D1119" stroke="#DFB05C" strokeWidth="2.2" />
                  <rect x="5.6" y="5.6" width="52.8" height="52.8" rx="13.6" stroke="#E9C274" strokeOpacity="0.22" strokeWidth="0.9" />
                  <path
                    d="M 48.2 17.6 C 42.2 14.5, 34.2 14.1, 26.8 15.8 C 13.4 18.8, 7.6 30.8, 12.6 41.2 C 19.2 54.4, 43.2 54.6, 51.2 37.0 C 53.9 31.2, 53.8 24.6, 50.6 19.0 C 52.3 24.4, 51.9 29.5, 49.8 33.8 C 42.0 50.2, 19.2 50.0, 13.7 39.0 C 9.4 30.4, 15.0 19.6, 27.6 16.6 C 34.8 14.9, 42.4 15.4, 48.2 17.6 Z"
                    fill="#E2B560"
                  />
                  <path d="M 32 11.2 L 45.2 40.4 L 39.2 42.2 L 32 24.4 Z" fill="#A16F20" />
                  <path d="M 32 11.2 L 32 24.4 L 24.8 42.2 L 18.8 40.4 Z" fill="#F2D086" />
                  <polygon points="32,30.2 35.4,34.8 32,39.4 28.6,34.8" fill="#FFF7DF" />
                </svg>
              )}
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 4 }}>
                  <span>AN&nbsp;</span>
                  <span style={{ color: "#E8C379" }}>CƯ</span>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: 4,
                    color: "#A3ACB9",
                    marginTop: 4,
                  }}
                >
                  SPATIAL REALTY · VIETNAM
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 14px",
                borderRadius: 999,
                background: "rgba(232, 195, 121, 0.12)",
                border: "1px solid rgba(232, 195, 121, 0.42)",
                color: "#F5DC9F",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: 0.6,
              }}
            >
              <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
                <polygon points="6,0.5 11.5,6 6,11.5 0.5,6" fill="#F5DC9F" />
              </svg>
              <span>Crafted by NguyenVuHuy</span>
            </div>
          </div>

          {/* Headline */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: 3,
                color: "#E8C379",
              }}
            >
              Spatial Real Estate · {CURRENT_YEAR}
            </div>
            <div
              style={{
                fontSize: 46,
                fontWeight: 700,
                lineHeight: 1.15,
                color: "#F5F2EB",
                display: "flex",
              }}
            >
              Tìm tổ ấm chỉ bằng một câu nói
            </div>
            <div style={{ fontSize: 19, lineHeight: 1.5, color: "#B8BFCE", display: "flex" }}>
              Sa bàn 3D WebGL thời gian thực, Tour 360° không gian, Định giá AI AVM &amp; Pháp lý Sổ hồng xác thực.
            </div>
          </div>

          {/* Architectural Telemetry Pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {["Sa bàn 3D WebGL", "Tour 360° Spatial", "AI Định Giá AVM", "100% eKYC & CCHN"].map((tag) => (
              <div
                key={tag}
                style={{
                  display: "flex",
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: "rgba(217, 174, 98, 0.12)",
                  border: "1px solid rgba(217, 174, 98, 0.38)",
                  color: "#F2D28B",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                {tag}
              </div>
            ))}
          </div>
        </div>

        {/* Right Skyline Frame */}
        {heroUri && (
          <div style={{ width: "38%", height: "100%", display: "flex", position: "relative" }}>
            <img
              src={heroUri}
              alt="AnCư Spatial Realty Skyline"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        )}
      </div>
    ),
    { ...size, fonts },
  );
}
