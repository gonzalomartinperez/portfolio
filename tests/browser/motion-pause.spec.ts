import { expect, type Page, test } from "@playwright/test";
import { chrome } from "../../content/chrome";

const toggles = (page: Page, label: string) => page.getByRole("button", { name: label });

for (const [prefix, locale] of [
  ["", "en"],
  ["/es", "es"],
] as const) {
  const label = chrome[locale].pauseMotion;

  test.describe(`${locale} motion pause`, () => {
    test("toggle pauses motion in the header and the footer and persists across reload", async ({
      page,
    }) => {
      await page.goto(prefix || "/", { waitUntil: "load" });
      const buttons = toggles(page, label);
      await expect(buttons).toHaveCount(2);
      const header = page.locator("body > header").getByRole("button", { name: label });
      const footer = page.locator("body > footer").getByRole("button", { name: label });
      await expect(header).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "running");

      const box = await header.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);

      await header.click();
      await expect(header).toHaveAttribute("aria-pressed", "true");
      await expect(footer).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "paused");

      await page.reload({ waitUntil: "load" });
      await expect(footer).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "paused");

      await footer.click();
      await expect(footer).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "running");
      await page.reload({ waitUntil: "load" });
      await expect(header).toHaveAttribute("aria-pressed", "false");
    });

    test("a reduced-motion change at runtime pauses motion and its removal resumes it", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(prefix || "/", { waitUntil: "load" });
      const header = page.locator("body > header").getByRole("button", { name: label });
      await expect(header).toHaveAttribute("aria-pressed", "false");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(header).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "paused");
      await expect(header).toBeDisabled();

      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect(header).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "running");
    });

    test("below 360px the header control leaves the accessibility tree and the footer one stays", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(prefix || "/", { waitUntil: "load" });
      const header = page.locator("body > header").getByRole("button", { name: label });
      const footer = page.locator("body > footer").getByRole("button", { name: label });
      // getByRole only matches accessible elements, so a count of 0 means it is not exposed.
      await expect(header).toHaveCount(0);
      await expect(footer).toHaveCount(1);
      const hidden = page.locator("body > header button[aria-pressed]");
      await expect(hidden).toHaveCSS("display", "none");
      await expect(hidden).not.toBeFocused();
      await footer.scrollIntoViewIfNeeded();
      await footer.click();
      await expect(footer).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-motion", "paused");
    });
  });
}
