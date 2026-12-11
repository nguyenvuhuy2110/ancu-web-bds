// Sao chép Web Worker của MapLibre và font Be Vietnam Pro (.woff cho OpenGraph) vào /public/vendor.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(import.meta.resolve("maplibre-gl"));
const source = join(dirname(entry), "maplibre-gl-worker.mjs");
const targetDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vendor");

mkdirSync(targetDir, { recursive: true });
copyFileSync(source, join(targetDir, "maplibre-gl-worker.mjs"));
console.log("✓ Copied maplibre-gl-worker.mjs -> public/vendor");

const fontPkgDir = dirname(fileURLToPath(import.meta.resolve("@fontsource/be-vietnam-pro")));
const fontsTargetDir = join(targetDir, "fonts");
mkdirSync(fontsTargetDir, { recursive: true });

const ogFonts = [
  "be-vietnam-pro-vietnamese-400-normal.woff",
  "be-vietnam-pro-vietnamese-700-normal.woff",
  "be-vietnam-pro-latin-400-normal.woff",
  "be-vietnam-pro-latin-700-normal.woff",
];
for (const file of ogFonts) {
  copyFileSync(join(fontPkgDir, "files", file), join(fontsTargetDir, file));
}
console.log(`✓ Copied ${ogFonts.length} Be Vietnam Pro OG fonts -> public/vendor/fonts`);
