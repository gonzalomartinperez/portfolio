import { expect, test } from "@playwright/test";
import { viewportHeight, visualCases } from "./visual-matrix";

// Baselines are valid only from the pinned Playwright container; see docs/development.md.
const MASKED = 'canvas, video, [data-scene], [class*="arousel"], [class*="marquee"]';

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
