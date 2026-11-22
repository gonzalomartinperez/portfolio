/**
 * Renders the per-theme posters that reading routes show instead of the live solar scene (PF-D1).
 *
 *   node tools/scene-posters.ts [<origin>]    default origin https://127.0.0.1:3000
 *
 * Start a production build first (`npm run build`, then any static server for it). The script
 * opens `/stack` with the scene clock fixed, hides everything except the ambient field, captures
 * the WebGL canvas at the live reading composition and encodes
 * `public/images/scene-poster-{dark,light}-{desktop,mobile}.avif` with sharp.
 *
 * Headless Chromium uses a CPU rasterizer, which makes the engine switch to its lighter
 * configuration. The poster stands in for the full scene, so the renderer name is spoofed to
 * request the same configuration as a hardware GPU; frames are slow but deterministic.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const origin = process.argv[2] ?? "https://127.0.0.1:3000";
const output = fileURLToPath(new URL("../public/images/", import.meta.url));
const targets = [
  { name: "desktop", viewport: { width: 1600, height: 900 }, scale: 1 },
  { name: "mobile", viewport: { width: 390, height: 844 }, scale: 2 },
] as const;
const themes = ["dark", "light"] as const;
/** The solar clock, in scene seconds; the poster freezes one fixed composition. */
const solarTime = 0;

mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const theme of themes) {
    for (const target of targets) {
      const context = await browser.newContext({
        baseURL: origin,
        ignoreHTTPSErrors: true,
        viewport: target.viewport,
        deviceScaleFactor: target.scale,
      });
      await context.addInitScript((value: string) => {
        localStorage.setItem("theme", value);
        const unmasked = 0x9246;
        for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
          const native = proto.getParameter;
          proto.getParameter = function (this: WebGLRenderingContext, name: number) {
            return name === unmasked ? "Poster GPU" : native.call(this, name);
          };
        }
      }, theme);
      const page = await context.newPage();
      await page.goto(`/stack?solarDebug=1&solarTime=${solarTime}`);
      await page.waitForSelector('[data-solar-system][data-renderer="webgl"]', {
        timeout: 240_000,
      });
      // Freeze the render loop on the fixed frame; a CPU rasterizer otherwise never settles.
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForSelector('[data-solar-system][data-state="paused"]');
      await page.addStyleTag({
        content: "body > :not([data-ambient-field]) { visibility: hidden !important; }",
      });
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot({ type: "png", timeout: 120_000 });
      const file = path.join(output, `scene-poster-${theme}-${target.name}.avif`);
      const info = await sharp(png).avif({ quality: 50, effort: 6 }).toFile(file);
      console.log(
        `${path.relative(process.cwd(), file)} ${info.width}x${info.height} ${info.size} B`,
      );
      await context.close();
    }
  }
} finally {
  await browser.close();
}
