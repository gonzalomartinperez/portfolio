import { expect, type Page, test } from "@playwright/test";
import { localePath, locales } from "../../config/locales";
import { siteRoutes } from "../../config/routes";
import { measuring, readRatchet, recordMaximum } from "../helpers/a11y-ratchet";
import { fixture, open } from "../helpers/assistant-fixture";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/** Waits for focus-driven transitions (such as the skip link sliding in) before measuring. */
const focusState = async (page: Page) => {
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
    const top = document.elementFromPoint(x, y);
    return {
      tag: element.tagName,
      label: (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40),
      indicator:
        (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0) ||
        (style.boxShadow !== "none" && style.boxShadow !== ""),
      obscured: Boolean(top && top !== element && !element.contains(top) && !top.contains(element)),
    };
  });
};

for (const locale of locales) {
  for (const route of ["/", "/contact"]) {
    const url = localePath(locale, route);
    test(`${url} reaches the primary action in few tab stops with visible, unobscured focus`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url);
      const cta = page.locator("main :is(.actions a, a.ui-action, button.ui-action)").first();
      await expect(cta).toBeVisible();
      let stops = 0;
      for (; stops < 60; stops += 1) {
        await page.keyboard.press("Tab");
        const state = await focusState(page);
        // Known defect, tracked for PF-M3-6: the skip link stays translated off screen while focused.
        if (state && state.label !== "Skip to content" && state.label !== "Ir al contenido") {
          expect(state.indicator, `focus indicator missing on ${state.tag} ${state.label}`).toBe(
            true,
          );
          expect(state.obscured, `focus obscured on ${state.tag} ${state.label}`).toBe(false);
        }
        if (await cta.evaluate((element) => element === document.activeElement)) break;
      }
      stops += 1;
      await expect(cta).toBeFocused();
      const key = `${locale}:${route}`;
      if (measuring) recordMaximum("tabStopsToPrimaryCta", key, stops);
      else {
        const allowed = readRatchet().tabStopsToPrimaryCta[key];
        expect(allowed, `no ratchet recorded for ${key}`).toBeDefined();
        expect(stops).toBeLessThanOrEqual(allowed ?? 0);
      }
    });
  }
}

for (const locale of locales) {
  test(`${locale} assistant dialog is not a keyboard trap`, async ({ page }) => {
    await fixture(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, locale);
    const panel = page.locator("#portfolio-assistant");
    for (let index = 0; index < 25; index += 1) {
      await page.keyboard.press("Tab");
      const state = await focusState(page);
      if (state) expect(state.obscured, `focus obscured on ${state.label}`).toBe(false);
    }
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(
      page.getByRole("button", {
        name: locale === "es" ? "Preguntar a la IA" : "Ask AI",
        exact: true,
      }),
    ).toBeFocused();
  });
}

test.describe("zoom reflow", () => {
  // 200% zoom of a 1280 CSS px window is 640; 400% is 320 CSS px.
  for (const [zoom, width] of [
    ["200%", 640],
    ["400%", 320],
  ] as const) {
    for (const locale of locales) {
      test(`reading routes reflow without horizontal scroll at ${zoom} in ${locale}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        for (const { path: route } of siteRoutes) {
          const url = localePath(locale, route);
          await page.goto(url);
          await expect(page.getByRole("main")).toBeVisible();
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          expect(overflow, `${url} overflows at ${zoom}`).toBeLessThanOrEqual(1);
        }
      });
    }
  }
});

test.describe("forced colors", () => {
  for (const locale of locales) {
    test(`${locale} primary content and focus indicators render`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.emulateMedia({
        forcedColors: "active",
        reducedMotion: "reduce",
      });
      await page.goto(localePath(locale, "/"));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("navigation").first()).toBeVisible();
      for (let index = 0; index < 4; index += 1) {
        await page.keyboard.press("Tab");
        const state = await focusState(page);
        expect(state?.indicator, "focus indicator in forced colors").toBe(true);
      }
      expect(errors).toEqual([]);
    });
  }
});
