import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { localePath, locales } from "../../config/locales";
import { siteRoutes } from "../../config/routes";
import { measuring, readRatchet, recordMaximum } from "../helpers/a11y-ratchet";
import { fixture, open } from "../helpers/assistant-fixture";

const widths = [390, 1280] as const;
const themes = ["dark", "light"] as const;
const blocking = new Set(["serious", "critical"]);

async function setTheme(page: Page, theme: string) {
  await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
}

/** Fails on serious or critical findings and on any moderate count above the committed ratchet. */
async function audit(page: Page, route: string, label: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const severe = result.violations.filter(({ impact }) => impact && blocking.has(impact));
  expect(
    severe.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map((node) => node.target),
    })),
    `${label} has serious or critical findings`,
  ).toEqual([]);
  const ratchet = readRatchet().moderate;
  for (const { id, nodes } of result.violations.filter(
    ({ impact }) => !impact || !blocking.has(impact),
  )) {
    const key = `${route}::${id}`;
    if (measuring) recordMaximum("moderate", key, nodes.length);
    else
      expect(
        nodes.length,
        `${label}: ${key} exceeds ratchet ${ratchet[key] ?? 0}`,
      ).toBeLessThanOrEqual(ratchet[key] ?? 0);
  }
}

test.describe("axe wcag22aa matrix", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const locale of locales) {
    for (const { path: route } of siteRoutes) {
      for (const width of widths) {
        const url = localePath(locale, route);
        test(`${url} has no serious or critical findings by theme at ${width}px`, async ({
          page,
        }) => {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(url, { waitUntil: "domcontentloaded" });
          await expect(page.getByRole("main")).toBeVisible();
          for (const theme of themes) {
            await setTheme(page, theme);
            await audit(page, route, `${url} ${theme} ${width}px`);
          }
        });
      }
    }
  }

  for (const locale of locales) {
    for (const width of widths) {
      test(`${locale} assistant dialog is accessible at ${width}px`, async ({ page }) => {
        await fixture(page);
        await page.setViewportSize({ width, height: 900 });
        await open(page, locale);
        for (const theme of themes) {
          await setTheme(page, theme);
          await audit(page, "dialog:assistant", `${locale} assistant ${theme} ${width}px`);
        }
      });
    }
  }
});
