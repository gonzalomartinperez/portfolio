import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { localePath, locales } from "../../config/locales";
import { siteRoutes } from "../../config/routes";
import { measuring, readRatchet, recordMaximum } from "../helpers/a11y-ratchet";
import { fixture, open } from "../helpers/assistant-fixture";

test.skip(({ isMobile }) => isMobile, "The matrix sets its own widths on the desktop project");

const widths = [390, 1280] as const;
const themes = ["dark", "light"] as const;
type Theme = (typeof themes)[number];
const blocking = new Set(["serious", "critical"]);

/** The theme is stored before navigation so the pre-paint script applies it like a returning visitor. */
async function useTheme(page: Page, theme: Theme) {
  await page.addInitScript((value) => {
    try {
      window.localStorage.setItem("theme", value);
    } catch {
      // The attribute assertion below reports an unapplied theme.
    }
  }, theme);
}

/** Waits for `load`, React hydration of the header and the resolved theme before axe runs. */
async function settle(page: Page, theme: Theme) {
  await page.waitForLoadState("load");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const button = document.querySelector("header button");
        return Boolean(button && Object.keys(button).some((key) => key.startsWith("__reactFiber")));
      }),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const tokens = getComputedStyle(document.documentElement);
        const probe = document.createElement("span");
        probe.style.color = tokens.getPropertyValue("--surface-void");
        return getComputedStyle(document.body).backgroundColor === probe.style.color;
      }),
    )
    .toBe(true);
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
  );
}

/** Fails on serious or critical findings; moderate counts are bounded by the committed ratchet. */
async function audit(page: Page, route: string, contexts: string[], label: string) {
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
  const ratchet = readRatchet();
  const unmeasured = contexts.some((context) => ratchet.unmeasured.includes(context));
  for (const { id, nodes } of result.violations.filter(
    ({ impact }) => !impact || !blocking.has(impact),
  )) {
    const key = `${route}::${id}`;
    if (measuring) recordMaximum("moderate", key, nodes.length);
    else if (unmeasured && nodes.length > (ratchet.moderate[key] ?? 0))
      test.info().annotations.push({
        type: "a11y-unmeasured-moderate",
        description: `${label}: ${key} has ${nodes.length} node(s); record it per ratchets/a11y.json howToRecord`,
      });
    else
      expect(
        nodes.length,
        `${label}: ${key} exceeds ratchet ${ratchet.moderate[key] ?? 0}`,
      ).toBeLessThanOrEqual(ratchet.moderate[key] ?? 0);
  }
}

test.describe("axe wcag22aa matrix", () => {
  test.beforeEach(async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const locale of locales) {
    for (const { path: route } of siteRoutes) {
      for (const width of widths) {
        for (const theme of themes) {
          const url = localePath(locale, route);
          test(`${url} has no serious or critical findings in ${theme} at ${width}px`, async ({
            page,
          }) => {
            await useTheme(page, theme);
            await page.setViewportSize({ width, height: 900 });
            await page.goto(url, { waitUntil: "load" });
            await settle(page, theme);
            await audit(
              page,
              route,
              [`${locale}:${route}@${width}`, `${locale}:${route}@${width}:${theme}`],
              `${url} ${theme} ${width}px`,
            );
          });
        }
      }
    }
  }

  for (const locale of locales) {
    for (const width of widths) {
      for (const theme of themes) {
        test(`${locale} assistant dialog is accessible in ${theme} at ${width}px`, async ({
          page,
        }) => {
          await fixture(page);
          await useTheme(page, theme);
          await page.setViewportSize({ width, height: 900 });
          await open(page, locale);
          await settle(page, theme);
          await audit(
            page,
            "dialog:assistant",
            ["dialog:assistant"],
            `${locale} assistant ${theme} ${width}px`,
          );
        });
      }
    }
  }
});
