import { expect, test } from "@playwright/test";
import { viewportHeight, visualCases } from "./visual-matrix";

// Masks use stable data hooks: WebGL canvases, the hero scene and the moving tool rows.
// 390 px cases are desktop Chrome emulation, not a mobile device. Home coverage is mostly
// the header because the hero is masked.
// Baselines are valid only from the pinned Playwright container; see docs/how-to/develop.md.
const MASKED = "canvas, video, [data-scene], [data-tool-row]";

for (const item of visualCases()) {
  test(`${item.route.slug} ${item.theme} ${item.width}${item.reducedMotion ? " reduced-motion" : ""}`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: item.width,
      height: viewportHeight(item.width),
    });
    await page.emulateMedia({
      colorScheme: item.theme,
      reducedMotion: item.reducedMotion ? "reduce" : "no-preference",
    });
    await page.addInitScript((theme) => {
      try {
        localStorage.setItem("theme", theme);
      } catch {
        // Storage can be unavailable; the media query above still selects the scheme.
      }
    }, item.theme);
    await page.goto(item.route.path, { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", item.theme);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
      );
    });
    await expect(page).toHaveScreenshot(item.name, {
      fullPage: item.route.fullPage,
      animations: "disabled",
      caret: "hide",
      maxDiffPixelRatio: 0.01,
      mask: [page.locator(MASKED)],
    });
  });
}
