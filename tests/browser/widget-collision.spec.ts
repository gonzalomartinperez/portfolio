import { expect, type Page, test } from "@playwright/test";

// PF-M2-W: red tests for the launcher collision rules (widget plan sections 1.4 and 11, item 7).
// Each test is `test.fail()`: it must fail until PF-M5-W ships the launcher, the recruiter chip
// and back-to-top markers, then PF-M5-W removes the `test.fail()` calls. Today it fails at the
// first assertion because the launcher is still the "Ask AI" button without the M5 accessible
// name and the site has no `[data-primary-cta]`, `[data-recruiter-chip]` or `[data-back-to-top]`
// markers. Not tagged @journey, so the pull-request lane never runs it; the nightly desktop
// project does.
test.describe("@widget launcher collision", () => {
  test.skip(({ isMobile }) => isMobile, "desktop project only");

  const widths = [320, 360, 390, 430] as const;
  const launcherName = /^(open assistant chat|abrir chat del asistente)/i;
  const guarded = ["[data-primary-cta]", "[data-recruiter-chip]", "[data-back-to-top]"] as const;

  type Box = { x: number; y: number; width: number; height: number };
  const intersects = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  async function visibleBoxes(page: Page, selector: string): Promise<Box[]> {
    const boxes: Box[] = [];
    for (const element of await page.locator(selector).all()) {
      if (await element.isVisible()) {
        const box = await element.boundingBox();
        if (box) boxes.push(box);
      }
    }
    return boxes;
  }

  for (const width of widths) {
    test(`launcher never intersects the primary CTA, recruiter chip or back-to-top at ${width}px`, async ({
      page,
    }) => {
      test.fail(true, "PF-M5-W: the M5 launcher and collision markers do not exist yet");
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      const launcher = page.getByRole("button", { name: launcherName });
      // The intro waits for the LCP entry plus 3 s, so allow for it.
      await expect(launcher).toBeVisible({ timeout: 8_000 });
      for (const selector of guarded)
        await expect(page.locator(selector), `${selector} marker exists`).not.toHaveCount(0);
      const scrollable = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      for (const step of [0, 0.25, 0.5, 0.75, 1]) {
        await page.evaluate((top) => window.scrollTo(0, top), Math.round(scrollable * step));
        await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
        const box = await launcher.boundingBox();
        if (!box) continue; // hidden on a hit is allowed by rule 6
        for (const selector of guarded)
          for (const other of await visibleBoxes(page, selector))
            expect(intersects(box, other), `${selector} at scroll ${step * 100}%`).toBe(false);
      }
    });
  }
});
