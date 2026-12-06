import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { test } from "vitest";
import { solarTextureFiles, solarTextureVersion } from "../../config/solar-textures.ts";
import { checkRatchet, measureBuild } from "../../tools/bundle-attribution.ts";
import { coverageGaps, type RoutesManifest } from "../../tools/csp-report-only.ts";

/**
 * Performance budgets, measured against the real build output.
 *
 * These are transfer-size budgets, not a performance measurement: a passing run says the page
 * stayed within its weight allowance, not that it was fast for any particular visitor. Field
 * performance is not established anywhere in this repository.
 */

const root = fileURLToPath(new URL("../../", import.meta.url));
const staticDir = path.join(root, ".next", "static");

function walk(directory: string, extension: string, found: string[] = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full, extension, found);
    else if (entry.name.endsWith(extension)) found.push(full);
  }
  return found;
}

const gzippedKb = (file: string) => gzipSync(readFileSync(file)).length / 1024;
const totalGzippedKb = (files: string[]) => files.reduce((sum, file) => sum + gzippedKb(file), 0);

test("the build output exists", () => {
  assert.ok(
    statSync(staticDir, { throwIfNoEntry: false })?.isDirectory(),
    "run `npm run build` before the budget tests",
  );
});

test("the deferred hero and solar scenes share a 250 KiB gzip dependency budget", () => {
  const report = JSON.parse(readFileSync(path.join(root, ".next/scene-budget.json"), "utf8"));
  assert.ok(report.roots > 0, "the scene entry is missing from the compilation graph");
  assert.equal(report.initial, false, "scene libraries must not enter the initial client bundle");
  assert.ok(report.files.length > 0);
  assert.ok(report.heroEntryFiles.length > 0, "the hero renderer entry is missing");
  assert.ok(report.solarEntryFiles.length > 0, "the solar renderer entry is missing");
  const size = totalGzippedKb(report.files.map((file: string) => path.join(root, ".next", file)));
  assert.ok(size <= 250, `scene dependency closure is ${size.toFixed(1)} KiB gzip (budget 250)`);
});

test("every inline script of every prerendered page is in its Report-Only script-src (ADR 0011)", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(root, ".next", "routes-manifest.json"), "utf8"),
  ) as RoutesManifest;
  const gaps = coverageGaps(manifest, path.join(root, ".next", "server", "app"));
  assert.deepEqual(gaps, [], "run `npm run build`: it writes the rules after `next build`");
});

const solarDirectory = path.join(root, "public", "images", "solar-system");
type Texture = {
  file: string;
  bytes: number;
  sha256: string;
  width: number;
  height: number;
  encoding: string;
  variants?: Texture[];
};
const solarManifest = (): { assets: Texture[]; totalBytes: number; variantBytes: number } =>
  JSON.parse(readFileSync(path.join(solarDirectory, "manifest.json"), "utf8"));

test("local solar texture maps stay under 8 MiB and match their reviewed manifest", async () => {
  const { createHash } = await import("node:crypto");
  const manifest = solarManifest();
  assert.equal(manifest.assets.length, 16);
  const verify = (entry: { file: string; bytes: number; sha256: string }) => {
    const content = readFileSync(path.join(solarDirectory, entry.file));
    assert.equal(content.length, entry.bytes, entry.file);
    assert.equal(createHash("sha256").update(content).digest("hex"), entry.sha256, entry.file);
    return content.length;
  };
  let bytes = 0;
  let variantBytes = 0;
  for (const asset of manifest.assets) {
    assert.match(asset.file, /^[a-z-]+\.webp$/);
    bytes += verify(asset);
    for (const variant of asset.variants ?? []) {
      const name = asset.file.replace(/\.webp$/, "");
      assert.equal(variant.file, `${name}-${variant.width}.webp`);
      assert.ok(variant.width < asset.width, `${variant.file} must be a downscale`);
      assert.equal(variant.height, Math.round((asset.height * variant.width) / asset.width));
      assert.equal(variant.encoding, asset.encoding, variant.file);
      variantBytes += verify(variant);
    }
  }
  assert.equal(bytes, manifest.totalBytes);
  assert.equal(variantBytes, manifest.variantBytes);
  assert.ok(bytes < 8 * 1024 * 1024, `solar texture transfer is ${(bytes / 1024).toFixed(1)} KiB`);
});

/** Every hashed map URL that the prerendered static scene references. */
function fallbackTextures() {
  const html = readFileSync(path.join(root, ".next", "server", "app", "stack.html"), "utf8");
  const urls = new Set(html.match(/\/images\/solar-system\/[a-z0-9-]+\.webp\?v=[0-9a-f]{16}\b/g));
  return [...urls].map((url) => {
    const [file, version] = url.replace("/images/solar-system/", "").split("?v=");
    const entry = solarTextureFiles.find((candidate) => candidate.file === file);
    assert.ok(entry, `${file} is not a reviewed map`);
    assert.equal(solarTextureVersion(entry.sha256), version, `${file} must use its current hash`);
    return entry;
  });
}

test("the static solar scene uses thumbnails within a 320 KiB allowance", () => {
  const maps = fallbackTextures();
  assert.equal(maps.length, 11, "one map per fallback body");
  const bytes = maps.reduce((sum, map) => sum + map.bytes, 0);
  assert.ok(bytes <= 320 * 1024, `fallback textures are ${(bytes / 1024).toFixed(1)} KiB`);
});

test("wide reading mode downloads at most 2.5 MiB of solar textures", () => {
  // Mirrors textureLimits.reading in solar-system-engine.ts: every map uploads at most 512
  // texels; the loader picks the smallest covering variant and decodes it down to 512.
  const reading = solarManifest().assets.map((asset) => {
    const needed = 512;
    const widths = [...(asset.variants ?? []), asset].sort((a, b) => a.width - b.width);
    return widths.find((entry) => entry.width >= needed) ?? asset;
  });
  const files = new Map([...reading, ...fallbackTextures()].map((map) => [map.file, map.bytes]));
  const bytes = [...files.values()].reduce((sum, size) => sum + size, 0);
  assert.ok(bytes <= 2.5 * 1024 * 1024, `reading textures are ${(bytes / 1024).toFixed(1)} KiB`);
});

test("existing portfolio styles retain their 25 KiB gzip budget", () => {
  const assistant = JSON.parse(
    readFileSync(path.join(root, ".next/assistant-budget.json"), "utf8"),
  );
  assert.ok(assistant.roots > 0, "assistant entry must be present in the compilation graph");
  assert.equal(assistant.initial, false, "assistant rendering libraries must be deferred");
  const deferred = new Set(assistant.css.map((file: string) => path.join(root, ".next", file)));
  const files = walk(staticDir, ".css");
  assert.ok(deferred.size > 0, "the lazy feature must have separately measurable CSS");
  const size = totalGzippedKb(files.filter((file) => !deferred.has(file)));
  assert.ok(size <= 25, `Portfolio CSS is ${size.toFixed(1)} KiB gzip, budget is 25 KiB`);
});

test("new deferred assistant styles have an explicit 4 KiB gzip allowance", () => {
  const assistant = JSON.parse(
    readFileSync(path.join(root, ".next/assistant-budget.json"), "utf8"),
  );
  const size = totalGzippedKb(assistant.css.map((file: string) => path.join(root, ".next", file)));
  assert.ok(size <= 4, `Deferred assistant CSS is ${size.toFixed(1)} KiB gzip, budget is 4 KiB`);
});

test("the portrait stays under 80 KB", () => {
  const portrait = path.join(root, "media", "identity", "portrait.avif");
  const size = statSync(portrait).size / 1024;
  assert.ok(size < 80, `portrait is ${size.toFixed(1)} KB, budget is 80 KB`);
});

test("non-scene client chunks stay under 80 KiB gzip", () => {
  const report = JSON.parse(readFileSync(path.join(root, ".next/scene-budget.json"), "utf8"));
  const sceneFiles = new Set(report.files.map((file: string) => path.resolve(root, ".next", file)));
  for (const file of walk(staticDir, ".js")) {
    if (sceneFiles.has(file)) continue;
    const size = gzippedKb(file);
    assert.ok(size < 80, `${path.basename(file)} is ${size.toFixed(1)} KB gzipped`);
  }
});

test("prerendered HTML stays under 70 KB gzipped per page", () => {
  const serverDir = path.join(root, ".next", "server", "app");
  const pages = walk(serverDir, ".html");
  assert.ok(pages.length > 0, "no prerendered HTML found");
  for (const page of pages) {
    const size = gzippedKb(page);
    assert.ok(size < 70, `${path.relative(serverDir, page)} is ${size.toFixed(1)} KB gzipped`);
  }
});

test("technology illustrations reference one shared sprite generated from lucide-react", async () => {
  const { renderTechnologyIllustrationSprite, spriteFile } = await import(
    "../../tools/technology-illustrations.ts"
  );
  const sprite = readFileSync(spriteFile, "utf8");
  assert.equal(
    sprite,
    renderTechnologyIllustrationSprite(),
    "run `node tools/technology-illustrations.ts --write` to regenerate the sprite",
  );
  const home = readFileSync(path.join(root, ".next", "server", "app", "index.html"), "utf8");
  const marks = home.match(/<svg[^>]*data-representation="illustration"[^>]*>.*?<\/svg>/g) ?? [];
  assert.ok(marks.length > 0, "the home page renders no technology illustrations");
  for (const mark of marks) {
    const symbol = mark.match(
      /^<svg[^>]*><use href="\/technology-illustrations\.svg#([a-z0-9-]+)"><\/use><\/svg>$/,
    )?.[1];
    assert.ok(symbol, `illustration is not a sprite reference: ${mark.slice(0, 120)}`);
    assert.ok(sprite.includes(`<symbol id="${symbol}"`), `sprite has no "${symbol}" symbol`);
  }
});

test("initial JavaScript per route stays within the bundle ratchet", () => {
  const ratchet = JSON.parse(readFileSync(path.join(root, "ratchets", "bundle.json"), "utf8"));
  const { failures, aboveTarget } = checkRatchet(measureBuild(root), ratchet);
  if (aboveTarget.length > 0)
    console.warn(`initial JS above target (${ratchet.mode} mode):\n${aboveTarget.join("\n")}`);
  assert.deepEqual(failures, []);
});

test("no source map is published to the client", () => {
  const maps = walk(staticDir, ".map");
  assert.equal(maps.length, 0, `client source maps published: ${maps.length}`);
});
