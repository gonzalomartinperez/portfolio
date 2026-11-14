import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const widths = [320, 390];

for (const width of widths) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 700 }, hasTouch: false, isMobile: false });
    test.slow();

    test(`header stays pinned to the top after scrolling at ${width}px`, async ({ page }) => {
      await page.goto("/", { waitUntil: "load" });
      const header = page.locator("body > header");
      await expect(header).toBeVisible();
      await expect(header).toHaveCSS("position", "sticky");
      await page.evaluate(() => window.scrollTo(0, 600));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
      const box = await header.boundingBox();
      expect(box?.y).toBe(0);
    });

    test(`skip link is visible on focus and moves focus to main at ${width}px`, async ({
      page,
    }) => {
      await page.goto("/about", { waitUntil: "load" });
      await page.keyboard.press("Tab");
      const link = page.locator(".skip-link");
      await expect(link).toBeFocused();
      await expect
        .poll(async () => (await link.boundingBox())?.y ?? Number.NEGATIVE_INFINITY)
        .toBeGreaterThanOrEqual(0);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      await expect(page.locator("main")).toBeFocused();
    });

    test(`header and footer targets meet the 44px size at ${width}px`, async ({ page }) => {
      await page.goto("/", { waitUntil: "load" });
      const results = await new AxeBuilder({ page })
        .options({ runOnly: ["target-size"] })
        .include("body > header")
        .include("body > footer")
        .analyze();
      expect(results.violations).toEqual([]);
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "body > header :is(a, button), body > footer :is(a, button):not(p a)",
          ),
        ]
          .map((element) => ({
            label: element.textContent?.trim(),
            box: element.getBoundingClientRect(),
          }))
          .filter(({ box }) => box.height > 0 && box.height < 44)
          .map(({ label, box }) => `${label}:${Math.round(box.height)}`),
      );
      expect(small).toEqual([]);
    });
  });
}
