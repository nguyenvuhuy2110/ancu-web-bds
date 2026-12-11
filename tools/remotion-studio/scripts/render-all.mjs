import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(STUDIO_DIR, "../..");
const PUBLIC_DIR = path.join(REPO_ROOT, "apps/web/public");
const VIDEOS_DIR = path.join(PUBLIC_DIR, "videos");
const OUT_DIR = path.join(STUDIO_DIR, "out");

const FFMPEG_BIN = path.join(
  STUDIO_DIR,
  "node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe",
);
const FFPROBE_BIN = path.join(
  STUDIO_DIR,
  "node_modules/@remotion/compositor-win32-x64-msvc/ffprobe.exe",
);

/**
 * Resolve a local Chromium binary so Remotion renders fast with zero redundant browser downloads.
 */
function findBrowser() {
  const localAppData = process.env.LOCALAPPDATA ?? "";
  const pwRoot = path.join(localAppData, "ms-playwright");
  if (fs.existsSync(pwRoot)) {
    const entries = fs.readdirSync(pwRoot).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith("chromium_headless_shell-")) {
        const candidate = path.join(pwRoot, entry, "chrome-win/headless_shell.exe");
        if (fs.existsSync(candidate)) {
          return { browserExecutable: candidate, chromeMode: "headless-shell" };
        }
      }
    }
    for (const entry of entries) {
      if (entry.startsWith("chromium-")) {
        const candidate = path.join(pwRoot, entry, "chrome-win/chrome.exe");
        if (fs.existsSync(candidate)) {
          return { browserExecutable: candidate, chromeMode: "chrome-for-testing" };
        }
      }
    }
  }
  const sysChrome = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Google/Chrome/Application/chrome.exe");
  if (fs.existsSync(sysChrome)) {
    return { browserExecutable: sysChrome, chromeMode: "chrome-for-testing" };
  }
  return { browserExecutable: undefined, chromeMode: "headless-shell" };
}

/**
 * Parse top-level ISO BMFF / MP4 atoms to confirm `moov` appears before `mdat` (+faststart).
 */
function checkFaststart(mp4Path) {
  const fd = fs.openSync(mp4Path, "r");
  try {
    const stat = fs.fstatSync(fd);
    let offset = 0;
    let moovOffset = -1;
    let mdatOffset = -1;
    const header = Buffer.alloc(16);

    while (offset + 8 <= stat.size) {
      fs.readSync(fd, header, 0, 16, offset);
      let size = header.readUInt32BE(0);
      const type = header.toString("ascii", 4, 8);
      if (size === 1) {
        size = Number(header.readBigUInt64BE(8));
      } else if (size === 0) {
        size = stat.size - offset;
      }
      if (type === "moov" && moovOffset === -1) moovOffset = offset;
      if (type === "mdat" && mdatOffset === -1) mdatOffset = offset;
      if (size < 8) break;
      offset += size;
    }
    return { faststart: moovOffset !== -1 && mdatOffset !== -1 && moovOffset < mdatOffset, moovOffset, mdatOffset };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Normalize to strict TV-range BT.709 `yuv420p` H.264 with `+faststart` (`moov` before `mdat`)
 * and atomically rename into `apps/web/public/videos/` so port 3000 never reads a partial file.
 */
function finalizeFaststartYuv420p(srcMp4, finalMp4, deleteSrc = true) {
  fs.mkdirSync(path.dirname(finalMp4), { recursive: true });
  const stageFinal = path.join(OUT_DIR, `${path.basename(finalMp4)}.final.mp4`);
  execFileSync(
    FFMPEG_BIN,
    [
      "-y",
      "-v",
      "error",
      "-i",
      srcMp4,
      "-an",
      "-c:v",
      "libx264",
      "-profile:v",
      "high",
      "-level:v",
      "4.0",
      "-pix_fmt",
      "yuv420p",
      "-vf",
      "scale=in_range=full:out_range=tv",
      "-color_range",
      "tv",
      "-colorspace",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_primaries",
      "bt709",
      "-crf",
      "21",
      "-preset",
      "fast",
      "-movflags",
      "+faststart",
      stageFinal,
    ],
    { stdio: "inherit" },
  );
  fs.copyFileSync(stageFinal, finalMp4);
  fs.unlinkSync(stageFinal);
  if (deleteSrc && srcMp4 !== finalMp4 && fs.existsSync(srcMp4)) {
    fs.unlinkSync(srcMp4);
  }
}

function probeVideo(mp4Path) {
  const raw = execFileSync(
    FFPROBE_BIN,
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=codec_name,pix_fmt,width,height,r_frame_rate,duration",
      "-of",
      "json",
      mp4Path,
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(raw);
  const s = parsed.streams?.[0] ?? {};
  const sizeBytes = fs.statSync(mp4Path).size;
  const fsInfo = checkFaststart(mp4Path);
  return {
    file: path.basename(mp4Path),
    codec: s.codec_name,
    pixFmt: s.pix_fmt,
    resolution: `${s.width}x${s.height}`,
    fps: s.r_frame_rate,
    durationSec: Number(s.duration || 0).toFixed(2),
    sizeMB: (sizeBytes / (1024 * 1024)).toFixed(2),
    faststart: fsInfo.faststart,
  };
}

async function loadCatalogFromTs() {
  const ts = await import("typescript");
  const srcPath = path.join(STUDIO_DIR, "src/data/catalog.ts");
  const code = fs.readFileSync(srcPath, "utf8");
  const transpiled = ts.default.transpileModule(code, {
    compilerOptions: {
      module: ts.default.ModuleKind.CommonJS,
      target: ts.default.ScriptTarget.ES2022,
    },
  });
  const mod = { exports: {} };
  const fn = new Function("exports", "module", transpiled.outputText);
  fn(mod.exports, mod);
  return mod.exports;
}

async function main() {
  const args = process.argv.slice(2);
  const onlyArg = args.find((a) => a.startsWith("--only="))?.split("=")[1];
  const listArg = args.find((a) => a.startsWith("--list="))?.split("=")[1];
  const stillsOnly = args.includes("--stills-only");
  const skipStills = args.includes("--no-stills");
  const verifyAll = args.includes("--verify-all");
  const normalizeArg = args.find((a) => a.startsWith("--normalize="))?.split("=")[1];

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { HERO_BRAND_FILM_PROPS, PROPERTY_TOURS_CATALOG } = await loadCatalogFromTs();

  if (normalizeArg) {
    const names = normalizeArg.split(",").map((s) => s.trim()).filter(Boolean);
    for (const name of names) {
      const file = name.endsWith(".mp4") ? name : `${name}.mp4`;
      const full = path.join(VIDEOS_DIR, file);
      if (!fs.existsSync(full)) throw new Error(`Cannot normalize missing file: ${full}`);
      const t0 = Date.now();
      finalizeFaststartYuv420p(full, full, false);
      const info = probeVideo(full);
      console.log(
        `[normalize] ${info.file} -> ${info.resolution} ${info.codec}/${info.pixFmt} ${info.durationSec}s ${info.sizeMB}MB faststart=${info.faststart} (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
      );
    }
    if (!onlyArg && !listArg && !stillsOnly && !verifyAll) return;
  }

  if (verifyAll) {
    const allFiles = ["hero-saigon.mp4", ...PROPERTY_TOURS_CATALOG.map((t) => t.outputFile)];
    const rows = allFiles.map((f) => probeVideo(path.join(VIDEOS_DIR, f)));
    console.table(rows);
    const bad = rows.filter(
      (r) =>
        r.codec !== "h264" ||
        r.pixFmt !== "yuv420p" ||
        r.resolution !== "1280x720" ||
        !r.faststart ||
        Number(r.durationSec) < 9.9 ||
        Number(r.durationSec) > 12.2 ||
        Number(r.sizeMB) < 0.3 ||
        Number(r.sizeMB) > 6.5,
    );
    if (bad.length > 0) {
      throw new Error(`Verification failed for: ${JSON.stringify(bad, null, 2)}`);
    }
    console.log(`[verify-all] PASS: ${rows.length}/16 videos verified 1280x720 H.264 yuv420p +faststart!`);
    return;
  }

  // Pre-flight verify every referenced photo exists on disk & all 15 tour image sets are 100% disjoint
  const seenTourImages = new Set();
  for (const tour of PROPERTY_TOURS_CATALOG) {
    for (const plate of tour.plates) {
      const full = path.join(PUBLIC_DIR, plate.src);
      if (!fs.existsSync(full)) {
        throw new Error(`Missing tour image asset: ${full} (tour ${tour.id})`);
      }
      if (seenTourImages.has(plate.src)) {
        throw new Error(`Duplicate photo detected across tours: ${plate.src} (${tour.id})`);
      }
      seenTourImages.add(plate.src);
    }
  }
  for (const ch of HERO_BRAND_FILM_PROPS.chapters) {
    const full = path.join(PUBLIC_DIR, ch.src);
    if (!fs.existsSync(full)) throw new Error(`Missing hero image asset: ${full}`);
  }
  console.log(`[preflight] Verified ${seenTourImages.size} disjoint tour plates + ${HERO_BRAND_FILM_PROPS.chapters.length} hero plates.`);

  console.log("[bundle] Bundling Remotion 4 Studio once...");
  const serveUrl = await bundle({
    entryPoint: path.join(STUDIO_DIR, "src/index.ts"),
    publicDir: PUBLIC_DIR,
    webpackOverride: (config) => config,
  });

  const { browserExecutable, chromeMode } = findBrowser();
  const concurrency = Math.min(6, Math.max(2, os.cpus().length - 1));
  console.log(`[browser] Using ${browserExecutable ?? "Remotion bundled"} (mode=${chromeMode}, concurrency=${concurrency})`);

  const browser = await openBrowser("chrome", {
    browserExecutable,
    chromeMode,
  });

  const results = [];

  try {
    // 1. Render preview stills for visual verification
    if (stillsOnly || (!skipStills && !listArg && !onlyArg)) {
      const heroComp = await selectComposition({
        serveUrl,
        id: "HeroBrandFilm",
        inputProps: HERO_BRAND_FILM_PROPS,
        puppeteerInstance: browser,
      });
      const tourComp = await selectComposition({
        serveUrl,
        id: "PropertyCinemaTour",
        inputProps: PROPERTY_TOURS_CATALOG[0],
        puppeteerInstance: browser,
      });
      const longTitleTour = PROPERTY_TOURS_CATALOG.find((t) => t.id === "tour-unit-3004") ?? PROPERTY_TOURS_CATALOG[0];
      const longTourComp = await selectComposition({
        serveUrl,
        id: "PropertyCinemaTour",
        inputProps: longTitleTour,
        puppeteerInstance: browser,
      });

      const stillJobs = [
        { comp: heroComp, props: HERO_BRAND_FILM_PROPS, frame: 38, file: "still-hero-opening-crest.png" },
        { comp: heroComp, props: HERO_BRAND_FILM_PROPS, frame: 112, file: "still-hero-chapter-saigon.png" },
        { comp: heroComp, props: HERO_BRAND_FILM_PROPS, frame: 332, file: "still-hero-closing-signature.png" },
        { comp: tourComp, props: PROPERTY_TOURS_CATALOG[0], frame: 32, file: "still-tour-metropole-lowerthird.png" },
        { comp: longTourComp, props: longTitleTour, frame: 36, file: "still-tour-unit-3004-lowerthird.png" },
        { comp: tourComp, props: PROPERTY_TOURS_CATALOG[0], frame: 278, file: "still-tour-metropole-closing.png" },
      ];

      for (const job of stillJobs) {
        const outPng = path.join(OUT_DIR, job.file);
        await renderStill({
          composition: job.comp,
          serveUrl,
          output: outPng,
          frame: job.frame,
          inputProps: job.props,
          imageFormat: "png",
          puppeteerInstance: browser,
        });
        console.log(`[still] Rendered ${job.file} (frame ${job.frame})`);
      }

      if (stillsOnly) return;
    }

    const listSet = listArg ? new Set(listArg.split(",").map((s) => s.trim())) : null;

    // 2. Render HeroBrandFilm -> apps/web/public/videos/hero-saigon.mp4
    const shouldRenderHero = listSet
      ? listSet.has("hero") || listSet.has("hero-saigon")
      : !onlyArg || onlyArg === "hero" || onlyArg === "hero-saigon";

    if (shouldRenderHero) {
      const t0 = Date.now();
      const comp = await selectComposition({
        serveUrl,
        id: "HeroBrandFilm",
        inputProps: HERO_BRAND_FILM_PROPS,
        puppeteerInstance: browser,
      });
      const tmpOut = path.join(OUT_DIR, "hero-saigon.tmp.mp4");
      const finalOut = path.join(VIDEOS_DIR, "hero-saigon.mp4");
      await renderMedia({
        composition: comp,
        serveUrl,
        codec: "h264",
        pixelFormat: "yuv420p",
        crf: 18,
        x264Preset: "veryfast",
        imageFormat: "jpeg",
        jpegQuality: 92,
        outputLocation: tmpOut,
        inputProps: HERO_BRAND_FILM_PROPS,
        concurrency,
        puppeteerInstance: browser,
        enforceAudioTrack: false,
        muted: true,
      });
      finalizeFaststartYuv420p(tmpOut, finalOut, true);
      const info = probeVideo(finalOut);
      results.push(info);
      console.log(
        `[render] hero-saigon.mp4 -> ${info.resolution} ${info.codec}/${info.pixFmt} ${info.durationSec}s ${info.sizeMB}MB faststart=${info.faststart} (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
      );
    }

    // 3. Batch-render selected or all 15 PropertyCinemaTour videos
    const toursToRender = listSet
      ? PROPERTY_TOURS_CATALOG.filter((t) => listSet.has(t.id) || listSet.has(t.outputFile))
      : !onlyArg || onlyArg === "tours"
        ? PROPERTY_TOURS_CATALOG
        : onlyArg === "hero" || onlyArg === "hero-saigon"
          ? []
          : PROPERTY_TOURS_CATALOG.filter((t) => t.id === onlyArg || t.outputFile === onlyArg);

    for (const tour of toursToRender) {
      const t0 = Date.now();
      const comp = await selectComposition({
        serveUrl,
        id: "PropertyCinemaTour",
        inputProps: tour,
        puppeteerInstance: browser,
      });
      const tmpOut = path.join(OUT_DIR, `${tour.id}.tmp.mp4`);
      const finalOut = path.join(VIDEOS_DIR, tour.outputFile);
      await renderMedia({
        composition: comp,
        serveUrl,
        codec: "h264",
        pixelFormat: "yuv420p",
        crf: 18,
        x264Preset: "veryfast",
        imageFormat: "jpeg",
        jpegQuality: 92,
        outputLocation: tmpOut,
        inputProps: tour,
        concurrency,
        puppeteerInstance: browser,
        enforceAudioTrack: false,
        muted: true,
      });
      finalizeFaststartYuv420p(tmpOut, finalOut, true);
      const info = probeVideo(finalOut);
      results.push(info);
      console.log(
        `[render] ${tour.outputFile} -> ${info.resolution} ${info.codec}/${info.pixFmt} ${info.durationSec}s ${info.sizeMB}MB faststart=${info.faststart} (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
      );
    }

    if (results.length > 0) {
      console.log("\n=== RENDER SUMMARY ===");
      console.table(results);
      const bad = results.filter(
        (r) =>
          r.codec !== "h264" ||
          r.pixFmt !== "yuv420p" ||
          r.resolution !== "1280x720" ||
          !r.faststart,
      );
      if (bad.length > 0) {
        throw new Error(`Verification failed for: ${bad.map((b) => b.file).join(", ")}`);
      }
    }
  } finally {
    await browser.close({ silent: false });
  }
}

main().catch((err) => {
  console.error("[render-all] FAILED:", err);
  process.exit(1);
});
