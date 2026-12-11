"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  ArrowRight,
  Compass,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { TourHotspotLink, TourScene } from "@/lib/types";
import { cn } from "@/lib/utils";

export type VirtualTourMode = "residential" | "project" | "commercial" | "land";

interface PanoramaEngineApi {
  loadScene: (src: string) => void;
  portalJumpTo: (src: string, portalYaw: number, onMidpoint: () => void) => void;
  setAutoPan: (enabled: boolean) => void;
  zoomBy: (deltaFov: number) => void;
  nudge: (dLon: number, dLat: number) => void;
  resetView: () => void;
}

const COMPASS_DIRECTIONS = ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"] as const;

const RADAR_NODE_POSITIONS: [number, number][] = [
  [26, 72],
  [54, 30],
  [84, 52],
  [56, 78],
  [24, 32],
];

function headingToCardinal(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  return COMPASS_DIRECTIONS[Math.round(normalized / 45) % 8];
}

function hasWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl =
      c.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("experimental-webgl");
    if (!gl) return false;
    const ext = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();
    return true;
  } catch {
    return false;
  }
}

function resolveSceneHotspots(scenes: TourScene[], activeIndex: number): TourHotspotLink[] {
  const current = scenes[activeIndex];
  if (!current || scenes.length <= 1) return [];

  if (current.hotspots && current.hotspots.length > 0) {
    return current.hotspots
      .filter((h) => h.targetIndex >= 0 && h.targetIndex < scenes.length && h.targetIndex !== activeIndex)
      .map((h) => ({
        ...h,
        label: h.label.startsWith("→") ? h.label : `→ Đi tới: ${h.label}`,
      }));
  }

  const nextIdx = (activeIndex + 1) % scenes.length;
  const prevIdx = (activeIndex - 1 + scenes.length) % scenes.length;
  const generated: TourHotspotLink[] = [
    {
      targetIndex: nextIdx,
      label: `→ Đi tới: ${scenes[nextIdx].label}`,
      yaw: 34,
      pitch: -8,
    },
  ];
  if (prevIdx !== nextIdx) {
    generated.push({
      targetIndex: prevIdx,
      label: `→ Đi tới: ${scenes[prevIdx].label}`,
      yaw: -38,
      pitch: -7,
    });
  }
  return generated;
}

/**
 * Trình xem Spatial Tour 360° WebGL hình cầu thực (@ramichwebdesign style):
 * - Cổng dịch chuyển không gian 3D (Spatial Portal Hotspots) chiếu trực tiếp trong hình cầu 360°
 * - Chuyển cảnh thu phóng FOV mượt (75° -> 48° -> 75°) khi bước qua cổng phòng
 * - Mini-Floorplan Radar góc trái dưới với chóp nón góc nhìn camera xoay thời gian thực
 */
export function VirtualTourViewer({
  scenes,
  initialSceneIndex = 0,
  onSceneChange,
  mode = "residential",
}: {
  scenes: TourScene[];
  initialSceneIndex?: number;
  onSceneChange?: (idx: number) => void;
  mode?: VirtualTourMode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<PanoramaEngineApi | null>(null);
  const headingLabelRef = useRef<HTMLSpanElement>(null);
  const compassNeedleRef = useRef<SVGSVGElement>(null);
  const radarConeRef = useRef<SVGGElement>(null);
  const portalRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const portalHalfWidthsRef = useRef<number[]>([]);
  const activeHotspotsRef = useRef<TourHotspotLink[]>([]);

  const safeInitialIdx = Math.max(0, Math.min(scenes.length - 1, initialSceneIndex));
  const [sceneIdx, setSceneIdx] = useState(safeInitialIdx);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sceneLoading, setSceneLoading] = useState(() => Boolean((scenes[safeInitialIdx] ?? scenes[0])?.src));
  const [portalTransitioning, setPortalTransitioning] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);

  const current = scenes[sceneIdx] ?? scenes[0];
  const initialSrcRef = useRef(current?.src ?? "");
  const didInitialMountLoadRef = useRef(false);
  const skipNextDirectLoadRef = useRef(false);

  const activeHotspots = useMemo(() => resolveSceneHotspots(scenes, sceneIdx), [scenes, sceneIdx]);
  useEffect(() => {
    activeHotspotsRef.current = activeHotspots;
    portalHalfWidthsRef.current = [];
  }, [activeHotspots]);

  const selectSceneDirect = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(scenes.length - 1, nextIdx));
      setSceneIdx(clamped);
      onSceneChange?.(clamped);
    },
    [scenes.length, onSceneChange],
  );

  const handlePortalClick = useCallback(
    (hs: TourHotspotLink) => {
      const target = scenes[hs.targetIndex];
      if (!target) return;

      if (fallbackMode || !apiRef.current) {
        selectSceneDirect(hs.targetIndex);
        return;
      }

      setAutoRotate(false);
      setPortalTransitioning(true);
      skipNextDirectLoadRef.current = true;
      apiRef.current.portalJumpTo(target.src, hs.yaw, () => {
        setSceneIdx(hs.targetIndex);
        onSceneChange?.(hs.targetIndex);
        setTimeout(() => setPortalTransitioning(false), 220);
      });
    },
    [fallbackMode, onSceneChange, scenes, selectSceneDirect],
  );

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (fallbackMode) return;
    const host = canvasHostRef.current;
    if (!host) return;

    if (!hasWebGLSupport()) {
      const raf = requestAnimationFrame(() => setFallbackMode(true));
      return () => cancelAnimationFrame(raf);
    }

    const prefersReducedMotion =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full max-h-full max-w-full touch-none outline-none cursor-grab active:cursor-grabbing";

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      const raf = requestAnimationFrame(() => setFallbackMode(true));
      return () => cancelAnimationFrame(raf);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    host.replaceChildren(canvas);

    const width = Math.max(host.clientWidth, 280);
    const height = Math.max(host.clientHeight, 180);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1200);
    camera.position.set(0, 0, 0);

    const geometry = new THREE.SphereGeometry(500, 60, 40);
    geometry.scale(-1, 1, 1);

    const material = new THREE.MeshBasicMaterial({
      color: 0x0b0e14,
      transparent: false,
    });
    const sphere = new THREE.Mesh(geometry, material);
    scene.add(sphere);

    const loader = new THREE.TextureLoader();
    let activeTexture: THREE.Texture | null = null;
    let currentLoadedSrc = "";
    let disposed = false;
    let loadTicket = 0;

    function loadPanoramaTexture(src: string, onReady?: () => void) {
      if (!src) return;
      if (src === currentLoadedSrc && activeTexture) {
        setSceneLoading(false);
        onReady?.();
        return;
      }
      const ticket = ++loadTicket;
      requestAnimationFrame(() => {
        if (!disposed && ticket === loadTicket) setSceneLoading(true);
      });
      loader.load(
        src,
        (tex) => {
          if (disposed || ticket !== loadTicket) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;

          const prev = activeTexture;
          activeTexture = tex;
          currentLoadedSrc = src;
          material.color.setHex(0xffffff);
          material.map = tex;
          material.needsUpdate = true;
          if (prev) prev.dispose();
          setSceneLoading(false);
          onReady?.();
        },
        undefined,
        () => {
          if (!disposed && ticket === loadTicket) {
            setSceneLoading(false);
            onReady?.();
          }
        },
      );
    }

    // Initial lon = 180 keeps 2:1 equirectangular panoramas centered on load
    let lon = 180;
    let lat = 0;
    let velLon = 0;
    let velLat = 0;
    let targetFov = 75;
    let isDragging = false;
    let autoPanEnabled = !prefersReducedMotion;
    let portalAnim: {
      timer: number;
      duration: number;
      startLon: number;
      goalLon: number;
      swapped: boolean;
      nextSrc: string;
      onMidpoint: () => void;
    } | null = null;
    let lastPointer = { x: 0, y: 0 };
    const lookTarget = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      isDragging = true;
      autoPanEnabled = false;
      setAutoRotate(false);
      velLon = 0;
      velLat = 0;
      lastPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      lastPointer = { x: e.clientX, y: e.clientY };

      const sensitivity = camera.fov / 420;
      const dLon = -dx * sensitivity;
      const dLat = dy * sensitivity;
      lon += dLon;
      lat = Math.max(-68, Math.min(68, lat + dLat));
      velLon = dLon;
      velLat = dLat;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFov = Math.max(42, Math.min(92, targetFov + e.deltaY * 0.045));
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const ro = new ResizeObserver((entries) => {
      portalHalfWidthsRef.current = [];
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 180);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(host);

    apiRef.current = {
      loadScene: (src: string) => {
        portalAnim = null;
        lon = 180;
        lat = 0;
        velLon = 0;
        velLat = 0;
        targetFov = 75;
        loadPanoramaTexture(src);
      },
      portalJumpTo: (src: string, portalYaw: number, onMidpoint: () => void) => {
        autoPanEnabled = false;
        velLon = 0;
        velLat = 0;
        portalAnim = {
          timer: 0,
          duration: 0.68,
          startLon: lon,
          goalLon: 180 + portalYaw * 0.55,
          swapped: false,
          nextSrc: src,
          onMidpoint,
        };
      },
      setAutoPan: (enabled: boolean) => {
        autoPanEnabled = enabled && !prefersReducedMotion;
      },
      zoomBy: (deltaFov: number) => {
        targetFov = Math.max(42, Math.min(92, targetFov + deltaFov));
      },
      nudge: (dLon: number, dLat: number) => {
        autoPanEnabled = false;
        velLon += dLon;
        velLat += dLat;
      },
      resetView: () => {
        lon = 180;
        lat = 0;
        velLon = 0;
        velLat = 0;
        targetFov = 75;
      },
    };

    loadPanoramaTexture(initialSrcRef.current);

    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderedDeg = -1;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (portalAnim) {
        portalAnim.timer += dt;
        const progress = Math.min(1, portalAnim.timer / portalAnim.duration);
        if (progress < 0.5) {
          // Phase 1: Zoom FOV 75 -> 48 into the portal doorway
          const p1 = progress * 2;
          lon = THREE.MathUtils.lerp(portalAnim.startLon, portalAnim.goalLon, p1);
          camera.fov = THREE.MathUtils.lerp(75, 48, p1);
          camera.updateProjectionMatrix();
        } else {
          if (!portalAnim.swapped) {
            portalAnim.swapped = true;
            lon = 180;
            lat = 0;
            loadPanoramaTexture(portalAnim.nextSrc);
            portalAnim.onMidpoint();
          }
          // Phase 2: Settle FOV 48 -> 75 inside destination room
          const p2 = (progress - 0.5) * 2;
          camera.fov = THREE.MathUtils.lerp(48, 75, p2);
          targetFov = 75;
          camera.updateProjectionMatrix();
        }
        if (progress >= 1) {
          portalAnim = null;
        }
      } else {
        if (!isDragging) {
          if (autoPanEnabled) {
            lon += dt * 6.5;
          }
          lon += velLon;
          lat = Math.max(-68, Math.min(68, lat + velLat));
          const damping = Math.pow(0.91, dt * 60);
          velLon *= damping;
          velLat *= damping;
          if (Math.abs(velLon) < 0.002) velLon = 0;
          if (Math.abs(velLat) < 0.002) velLat = 0;
        }

        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * dt));
          camera.updateProjectionMatrix();
        }
      }

      const phi = THREE.MathUtils.degToRad(90 - lat);
      const theta = THREE.MathUtils.degToRad(lon);
      lookTarget.set(
        500 * Math.sin(phi) * Math.cos(theta),
        500 * Math.cos(phi),
        500 * Math.sin(phi) * Math.sin(theta),
      );
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);

      // Project 3D Spatial Portal Hotspots onto screen via vector.project(camera)
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      const hotspots = activeHotspotsRef.current;
      if (cw > 0 && ch > 0) {
        for (let i = 0; i < portalRefs.current.length; i++) {
          const btn = portalRefs.current[i];
          if (!btn) continue;
          const hs = hotspots[i];
          if (!hs) {
            btn.style.opacity = "0";
            btn.style.pointerEvents = "none";
            continue;
          }
          const hPhi = THREE.MathUtils.degToRad(90 - hs.pitch);
          const hTheta = THREE.MathUtils.degToRad(180 + hs.yaw);
          projVec.set(
            420 * Math.sin(hPhi) * Math.cos(hTheta),
            420 * Math.cos(hPhi),
            420 * Math.sin(hPhi) * Math.sin(hTheta),
          );
          projVec.project(camera);

          const behind = projVec.z > 1;
          const sx = (projVec.x * 0.5 + 0.5) * cw;
          const sy = (-projVec.y * 0.5 + 0.5) * ch;
          const inView = !behind && sx > 32 && sx < cw - 32 && sy > 64 && sy < ch - 84;

          let halfW = portalHalfWidthsRef.current[i];
          if (!halfW && btn.offsetWidth > 0) {
            halfW = Math.ceil(btn.offsetWidth * 0.5) + 12;
            portalHalfWidthsRef.current[i] = halfW;
          }
          const edgePadX = Math.min(Math.max(halfW || 140, 140), Math.max(48, Math.floor(cw * 0.46)));
          const minX = Math.min(edgePadX, cw * 0.5);
          const maxX = Math.max(cw - edgePadX, cw * 0.5);
          const clampedX = Math.min(Math.max(sx, minX), maxX);
          const minY = Math.min(76, ch * 0.5);
          const maxY = Math.max(ch - 92, ch * 0.5);
          const clampedY = Math.min(Math.max(sy, minY), maxY);

          btn.style.opacity = inView ? "1" : "0";
          btn.style.pointerEvents = inView ? "auto" : "none";
          btn.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -50%)`;
        }
      }

      // Update live compass + Mini-Floorplan Radar FOV cone without React re-renders
      const deg = ((Math.round(lon - 180) % 360) + 360) % 360;
      if (deg !== lastRenderedDeg) {
        lastRenderedDeg = deg;
        if (headingLabelRef.current) {
          headingLabelRef.current.textContent = `${deg}° · ${headingToCardinal(deg)}`;
        }
        if (compassNeedleRef.current) {
          compassNeedleRef.current.style.transform = `rotate(${deg}deg)`;
        }
        if (radarConeRef.current) {
          radarConeRef.current.setAttribute("transform", `rotate(${deg})`);
        }
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      apiRef.current = null;
      if (activeTexture) activeTexture.dispose();
      material.dispose();
      geometry.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [fallbackMode]);

  useEffect(() => {
    if (fallbackMode || !current?.src) return;
    if (!didInitialMountLoadRef.current) {
      didInitialMountLoadRef.current = true;
      return;
    }
    if (skipNextDirectLoadRef.current) {
      skipNextDirectLoadRef.current = false;
      return;
    }
    apiRef.current?.loadScene(current.src);
  }, [current?.src, fallbackMode]);

  useEffect(() => {
    apiRef.current?.setAutoPan(autoRotate);
  }, [autoRotate]);

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Safe no-op in headless/restricted contexts
    }
  }, []);

  const isResidential = mode === "residential";
  const portalHintText = isResidential
    ? "Spatial 360° · Bấm vòng tròn vàng để sang phòng"
    : "Spatial 360° · Bấm vòng tròn vàng để chuyển góc nhìn";

  if (fallbackMode) {
    return (
      <ClassicPanFallbackViewer
        scenes={scenes}
        sceneIdx={sceneIdx}
        hotspots={activeHotspots}
        onSelectScene={selectSceneDirect}
        onPortalClick={handlePortalClick}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        mode={mode}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      data-pano-loaded={sceneLoading ? "false" : "true"}
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-[#0B0E14] select-none"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Khung WebGL 360° hình cầu tương tác */}
      <div
        role="application"
        aria-label={`Không gian 360 độ WebGL: ${current.label}. Kéo chuột, dùng phím mũi tên để xoay hoặc bấm cổng dịch chuyển ${isResidential ? "sang phòng kế tiếp" : "để chuyển góc nhìn"}.`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            e.stopPropagation();
            setAutoRotate(false);
            apiRef.current?.nudge(-2.6, 0);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            setAutoRotate(false);
            apiRef.current?.nudge(2.6, 0);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            apiRef.current?.nudge(0, 1.8);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            e.stopPropagation();
            apiRef.current?.nudge(0, -1.8);
          } else if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            e.stopPropagation();
            apiRef.current?.zoomBy(-8);
          } else if (e.key === "-") {
            e.preventDefault();
            e.stopPropagation();
            apiRef.current?.zoomBy(8);
          }
        }}
        className="relative min-h-0 flex-1 overflow-hidden outline-none"
      >
        <div ref={canvasHostRef} className="absolute inset-0 h-full w-full overflow-hidden" />

        {/* Cross-fade veil during portal zoom transition */}
        <div
          className={cn(
            "pointer-events-none absolute inset-0 bg-[#0B0E14] transition-opacity duration-300",
            portalTransitioning ? "opacity-35" : "opacity-0",
          )}
        />

        {sceneLoading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
            <Loader2 className="size-8 animate-spin text-[#E6C783]" aria-hidden />
          </div>
        )}

        {/* Projected 3D Spatial Portal Hotspots inside 360° Sphere */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {activeHotspots.map((hs, idx) => (
            <button
              key={`${sceneIdx}-${hs.targetIndex}-${idx}`}
              ref={(el) => {
                portalRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => handlePortalClick(hs)}
              style={{ left: 0, top: 0, opacity: 0 }}
              className="group absolute z-10 flex flex-col items-center gap-1.5"
            >
              {/* Pulsing Champagne-Gold Spatial Portal Ring */}
              <span className="relative grid size-11 place-items-center rounded-full border-2 border-[#F5D996] bg-[#0B0F17]/80 shadow-[0_0_24px_rgba(217,177,102,0.65)] backdrop-blur-md transition-transform duration-200 group-hover:scale-110">
                <span
                  className="pointer-events-none absolute inset-0 animate-ping rounded-full border border-[#F5D996]/65"
                  aria-hidden
                />
                <ArrowRight className="size-4 text-[#F5D996]" aria-hidden />
              </span>
              <span className="max-w-[min(260px,calc(100vw-2rem))] truncate rounded-full border border-[#D9B166]/70 bg-[#0B0F17]/92 px-3 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-xl backdrop-blur-md group-hover:bg-[#D9B166] group-hover:text-[#111318]">
                {hs.label}
              </span>
            </button>
          ))}
        </div>

        {/* Readability gradients */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/75 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/88 to-transparent" />

        {/* Top-left Compass & Hint */}
        <div className="absolute left-4 top-4 z-20 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0E1218]/90 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            <Compass ref={compassNeedleRef} className="size-3.5 text-[#E6C783] transition-transform duration-75" aria-hidden />
            <span ref={headingLabelRef} className="tabular-nums">
              0° · Bắc
            </span>
          </span>
          <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-[#0E1218]/85 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md sm:inline-flex">
            <Move className="size-3.5 text-[#E6C783]" aria-hidden /> {portalHintText}
          </span>
        </div>

        {/* Top-right FOV, Auto-Rotate & Fullscreen Controls */}
        <div className="absolute right-4 top-4 z-20 flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => apiRef.current?.zoomBy(-9)}
            aria-label="Phóng to góc nhìn 360"
            className="grid size-9 place-items-center rounded-full border border-white/20 bg-[#0E1218]/90 text-white backdrop-blur-md transition hover:bg-[#1B222D]"
          >
            <ZoomIn className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => apiRef.current?.zoomBy(9)}
            aria-label="Thu nhỏ góc nhìn 360"
            className="grid size-9 place-items-center rounded-full border border-white/20 bg-[#0E1218]/90 text-white backdrop-blur-md transition hover:bg-[#1B222D]"
          >
            <ZoomOut className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => apiRef.current?.resetView()}
            aria-label="Đặt lại góc nhìn 360 ban đầu"
            className="grid size-9 place-items-center rounded-full border border-white/20 bg-[#0E1218]/90 text-white backdrop-blur-md transition hover:bg-[#1B222D]"
          >
            <RotateCcw className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-pressed={autoRotate}
            aria-label={autoRotate ? "Dừng tự xoay 360°" : "Tự xoay 360°"}
            onClick={() => setAutoRotate((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-[#0E1218]/90 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-[#1B222D]"
          >
            {autoRotate ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            <span className="hidden sm:inline">{autoRotate ? "Dừng tự xoay" : "Tự xoay 360°"}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Thoát toàn màn hình" : "Xem toàn màn hình"}
            className="grid size-9 place-items-center rounded-full border border-white/20 bg-[#0E1218]/90 text-white backdrop-blur-md transition hover:bg-[#1B222D]"
          >
            {isFullscreen ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
          </button>
        </div>

        {/* Interactive Mini-Floorplan Radar (Bottom-Left) */}
        {scenes.length > 1 && (
          <MiniFloorplanRadar
            scenes={scenes}
            activeIdx={sceneIdx}
            coneRef={radarConeRef}
            onTeleport={selectSceneDirect}
          />
        )}

        {/* Current Room Caption */}
        <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-10 text-center sm:left-48 sm:right-48">
          <p className="text-base font-semibold text-white">{current.label}</p>
          {current.hint && <p className="mt-0.5 line-clamp-2 text-xs text-white/85">{current.hint}</p>}
        </div>
      </div>

      {/* Bottom Connected Room Switcher Bar */}
      <div className="scrollbar-none flex shrink-0 items-center justify-start gap-2 overflow-x-auto border-t border-white/10 bg-[#0B0E14] px-4 py-2.5 sm:justify-center">
        {scenes.map((s, i) => (
          <button
            key={`${s.label}-${i}`}
            type="button"
            aria-pressed={i === sceneIdx}
            onClick={() => selectSceneDirect(i)}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition",
              i === sceneIdx ? "bg-[#D4B06A] text-[#141619]" : "bg-white/12 text-white hover:bg-white/20",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MiniFloorplanRadar({
  scenes,
  activeIdx,
  coneRef,
  onTeleport,
}: {
  scenes: TourScene[];
  activeIdx: number;
  coneRef?: React.RefObject<SVGGElement | null>;
  staticDeg?: number;
  onTeleport: (idx: number) => void;
}) {
  const nodes = scenes.slice(0, RADAR_NODE_POSITIONS.length).map((s, idx) => ({
    scene: s,
    idx,
    x: RADAR_NODE_POSITIONS[idx][0],
    y: RADAR_NODE_POSITIONS[idx][1],
  }));
  const activeNode = nodes[activeIdx] ?? nodes[0];

  return (
    <div
      aria-label="Radar sơ đồ không gian 360 độ"
      className="absolute bottom-3 left-4 z-20 hidden w-40 rounded-2xl border border-white/18 bg-[#0B0F17]/90 p-2.5 text-white shadow-2xl backdrop-blur-xl sm:block"
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#E6C783]">
        <span className="inline-flex items-center gap-1">
          <Navigation className="size-3" aria-hidden />
          Radar 360°
        </span>
        <span className="text-white/75">
          {activeIdx + 1}/{scenes.length}
        </span>
      </div>

      <div className="relative h-24 w-full rounded-xl border border-white/10 bg-[#121824]/90">
        <svg viewBox="0 0 110 100" className="h-full w-full overflow-visible" aria-hidden="true">
          {/* Architectural room perimeter lines */}
          <rect
            x="10"
            y="12"
            width="90"
            height="78"
            rx="8"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1.2"
          />
          <line x1="42" y1="12" x2="42" y2="90" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
          <line x1="42" y1="54" x2="100" y2="54" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />

          {/* Connection edges between walkable rooms */}
          {nodes.map((n, i) => {
            const next = nodes[(i + 1) % nodes.length];
            return (
              <line
                key={`edge-${n.idx}`}
                x1={n.x}
                y1={n.y}
                x2={next.x}
                y2={next.y}
                stroke="rgba(212,176,106,0.4)"
                strokeDasharray="2.5 2.5"
                strokeWidth="1.2"
              />
            );
          })}

          {/* Live rotating Camera FOV Cone centered on active room node */}
          {activeNode && (
            <g transform={`translate(${activeNode.x}, ${activeNode.y})`}>
              <g ref={coneRef} transform="rotate(0)">
                <path d="M 0 0 L -15 -26 A 30 30 0 0 1 15 -26 Z" fill="rgba(230, 199, 131, 0.34)" />
              </g>
            </g>
          )}
        </svg>

        {/* Clickable Room Teleport Pins */}
        {nodes.map((n) => {
          const isCurrent = n.idx === activeIdx;
          return (
            <button
              key={`radar-node-${n.idx}`}
              type="button"
              aria-label={`Dịch chuyển tới ${n.scene.label}`}
              title={n.scene.label}
              aria-pressed={isCurrent}
              onClick={() => onTeleport(n.idx)}
              style={{ left: `${(n.x / 110) * 100}%`, top: `${(n.y / 100) * 100}%` }}
              className={cn(
                "absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-transform hover:scale-125",
                isCurrent
                  ? "border-2 border-white bg-[#D4B06A] text-[#141619] shadow-[0_0_12px_rgba(212,176,106,0.9)]"
                  : "border border-[#D4B06A]/70 bg-[#0E1218] text-[#E6C783] hover:bg-[#D4B06A] hover:text-[#141619]",
              )}
            >
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Trình xem 360° dự phòng khi thiết bị không hỗ trợ WebGL (vẫn giữ đủ Portal Hotspots + Radar!) */
function ClassicPanFallbackViewer({
  scenes,
  sceneIdx,
  hotspots,
  onSelectScene,
  onPortalClick,
  autoRotate,
  onToggleAutoRotate,
  mode = "residential",
}: {
  scenes: TourScene[];
  sceneIdx: number;
  hotspots: TourHotspotLink[];
  onSelectScene: (idx: number) => void;
  onPortalClick: (hs: TourHotspotLink) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  mode?: VirtualTourMode;
}) {
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(50);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; startYaw: number; startPitch: number } | null>(null);

  useEffect(() => {
    if (!autoRotate || dragging) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      setYaw((y) => (y - dt * 0.035) % 3600);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate, dragging]);

  const current = scenes[sceneIdx] ?? scenes[0];
  const headingDeg = ((Math.round(-yaw * 0.25) % 360) + 360) % 360;

  return (
    <div
      data-pano-loaded="true"
      className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="application"
        aria-label={`Không gian 360 độ: ${current.label}. Kéo chuột hoặc dùng phím mũi tên để xoay góc nhìn.`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.stopPropagation();
            setYaw((y) => y + 48);
          } else if (e.key === "ArrowRight") {
            e.stopPropagation();
            setYaw((y) => y - 48);
          } else if (e.key === "ArrowUp") {
            e.stopPropagation();
            setPitch((p) => Math.max(15, p - 6));
          } else if (e.key === "ArrowDown") {
            e.stopPropagation();
            setPitch((p) => Math.min(85, p + 6));
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          dragRef.current = { x: e.clientX, y: e.clientY, startYaw: yaw, startPitch: pitch };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          setYaw(dragRef.current.startYaw + dx * 1.35);
          setPitch(Math.max(15, Math.min(85, dragRef.current.startPitch - dy * 0.12)));
        }}
        onPointerUp={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        style={{
          backgroundImage: `url("${current.src}")`,
          backgroundRepeat: "repeat-x",
          backgroundSize: "auto 122%",
          backgroundPosition: `${yaw}px ${pitch}%`,
        }}
        className={cn("relative min-h-0 flex-1 overflow-hidden touch-none", dragging ? "cursor-grabbing" : "cursor-grab")}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 to-transparent" />

        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1218]/90 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            <Compass className="size-3.5 text-[#E6C783]" aria-hidden /> {headingDeg}° · {headingToCardinal(headingDeg)}
          </span>
          <span className="hidden items-center gap-1.5 rounded-full bg-[#0E1218]/85 px-3 py-1.5 text-xs text-white backdrop-blur-md sm:inline-flex">
            <Move className="size-3.5" aria-hidden />{" "}
            {mode === "residential" ? "Kéo để xoay quanh phòng" : "Kéo để xoay góc nhìn 360°"}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleAutoRotate}
          className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#0E1218]/90 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-black"
        >
          {autoRotate ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
          {autoRotate ? "Dừng tự xoay" : "Tự xoay 360°"}
        </button>

        {/* Spatial Portal Buttons in Fallback Mode */}
        {hotspots.length > 0 && (
          <div className="absolute inset-x-4 top-1/2 flex -translate-y-1/2 flex-wrap items-center justify-center gap-3">
            {hotspots.slice(0, 2).map((hs, idx) => (
              <button
                key={`fb-portal-${hs.targetIndex}-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPortalClick(hs);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#F5D996] bg-[#0B0F17]/90 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition hover:bg-[#D4B06A] hover:text-[#141619]"
              >
                <ArrowRight className="size-3.5 text-[#F5D996]" aria-hidden />
                <span>{hs.label}</span>
              </button>
            ))}
          </div>
        )}

        {scenes.length > 1 && (
          <MiniFloorplanRadar
            scenes={scenes}
            activeIdx={sceneIdx}
            onTeleport={(idx) => {
              onSelectScene(idx);
              setPitch(50);
            }}
          />
        )}

        <div className="pointer-events-none absolute bottom-3 left-4 right-4 text-center sm:left-48 sm:right-48">
          <p className="text-base font-semibold text-white">{current.label}</p>
          {current.hint && <p className="mt-0.5 text-xs text-white/85">{current.hint}</p>}
        </div>
      </div>

      <div className="scrollbar-none flex shrink-0 items-center justify-start gap-2 overflow-x-auto border-t border-white/10 bg-[#0B0E14] px-4 py-2.5 sm:justify-center">
        {scenes.map((s, i) => (
          <button
            key={`${s.label}-${i}`}
            type="button"
            aria-pressed={i === sceneIdx}
            onClick={() => {
              onSelectScene(i);
              setPitch(50);
            }}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition",
              i === sceneIdx ? "bg-[#D4B06A] text-[#141619]" : "bg-white/12 text-white hover:bg-white/20",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
