import { expect, test } from "@playwright/test";
import { hydrated } from "./hydration.ts";

/** PF-M3-3: the home page on a phone (390 px) stays short, reachable and never gated by an opacity animation. */
const phone = { width: 390, height: 844 };
const heightBudget = 12_000;

const routes = [
  { path: "/", skipToProjects: "Skip to projects" },
  { path: "/es", skipToProjects: "Ir a los proyectos" },
] as const;

for (const { path, skipToProjects } of routes) {
  test.describe(`${path} at 390 px`, () => {
    test.use({ viewport: phone });

    test("the h1 is never held behind an opacity animation", async ({ page }) => {
      await page.goto(path);
      const heading = page.locator("h1");
      await expect(heading).toBeVisible();
      const gate = await heading.evaluate((element) => {
        let opacity = 1;
        for (let node: Element | null = element; node; node = node.parentElement) {
          opacity *= Number(getComputedStyle(node).opacity);
        }
        const animatesOpacity = document
          .getAnimations()
          .some(
            (animation) =>
              animation.effect instanceof KeyframeEffect &&
              animation.effect.target?.contains(element) &&
              animation.effect.getKeyframes().some((frame) => "opacity" in frame),
          );
        return { opacity, animatesOpacity };
      });
      expect(gate).toEqual({ opacity: 1, animatesOpacity: false });
    });

    test("Home has a single skip link and it comes first", async ({ page }) => {
      // Tab order does not depend on motion; skipping the live scene keeps the run deterministic.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await hydrated(page.locator("header button").first());
      await expect(page.locator(".skip-link")).toHaveCount(1);
      await page.keyboard.press("Tab");
      const first = page.locator(":focus");
      await expect(first).toHaveText(skipToProjects);
      await expect(first).toHaveAttribute("href", "#projects");
    });

    test("the skip to projects link lands on the projects", async ({ page }) => {
      await page.goto(path);
      await hydrated(page.locator("header button").first());
      await page.keyboard.press("Tab");
      await expect(page.locator(".skip-link").first()).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#projects$/);
      const top = await page.locator("#projects").evaluate((el) => el.getBoundingClientRect().top);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top).toBeLessThan(phone.height / 2);
    });

    test("collapsed technology chips add no tab stops until the list is opened", async ({
      page,
    }) => {
      // The list does not depend on motion; skipping the live scene keeps the run deterministic.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      const section = page.locator('section[aria-labelledby="technology-heading"]');
      const toggle = section.locator("input[aria-controls]");
      const id = await toggle.getAttribute("id");
      const label = section.locator(`label[for="${id}"]`);
      const panel = section.locator(`#${id}-panel`);
      const tabbable = () =>
        section.evaluate(
          (element) =>
            [...element.querySelectorAll<HTMLElement>("a[href], button, input")].filter(
              (item) => item.getClientRects().length > 0,
            ).length,
        );
      // The explore link, the curated chips and the toggle: no chip from the full list.
      expect(await tabbable()).toBeLessThanOrEqual(18);
      await expect(panel).toBeHidden();
      await label.click();
      await expect(panel).toBeVisible();
      expect(await tabbable()).toBeGreaterThan(100);
      await label.click();
      await expect(panel).toBeHidden();
    });
  });
}

test.describe("page height at 390 px", () => {
  test.use({ viewport: phone });

  // The scene journey is part of the measured height, so wait for it to run.
  for (const { path } of routes) {
    test(`${path} stays within the 12,000 px budget`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
      await page.evaluate(() => document.fonts.ready);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(height).toBeLessThanOrEqual(heightBudget);
    });
  }
});
