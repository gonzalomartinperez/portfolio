import { expect, type Page, test } from "@playwright/test";
import { localePath, locales } from "../../config/locales";
import { siteRoutes } from "../../config/routes";
import { measuring, readRatchet, recordMaximum } from "../helpers/a11y-ratchet";
import { fixture, open } from "../helpers/assistant-fixture";
import { hydrated } from "./hydration";

test.skip(({ isMobile }) => isMobile, "These journeys set their own widths on the desktop project");

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/**
 * Measures the focused element after focus-driven transitions have finished. The indicator is a
 * computed-style change between the focused and unfocused states, not merely any outline or shadow.
 */
const focusState = async (page: Page) => {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
  );
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element || element === document.body) return null;
    const rect = element.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
    const top = document.elementFromPoint(x, y);
    const paint = () => {
      const style = getComputedStyle(element);
      return [style.outlineStyle, style.outlineWidth, style.outlineColor, style.boxShadow].join(
        "|",
      );
    };
    const focused = paint();
    const previous = element.style.transition;
    element.style.transition = "none";
    element.blur();
    const unfocused = paint();
    element.focus({ focusVisible: true } as FocusOptions);
    element.style.transition = previous;
    return {
      tag: element.tagName,
      skipLink: element.classList.contains("skip-link"),
      label: (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40),
      indicator: focused !== unfocused,
      obscured: Boolean(top && top !== element && !element.contains(top) && !top.contains(element)),
    };
  });
};

test("skip link is visible when focused", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  await page.keyboard.press("Tab");
  // Home offers "Skip to projects" first; the focused one is the first skip link.
  const link = page.locator(".skip-link").first();
  await expect(link).toBeFocused();
  await expect
    .poll(async () => (await link.boundingBox())?.y ?? Number.NEGATIVE_INFINITY)
    .toBeGreaterThanOrEqual(0);
});

for (const locale of locales) {
  for (const route of ["/", "/contact"]) {
    const url = localePath(locale, route);
    test(`${url} reaches the primary action in few tab stops with visible, unobscured focus`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url, { waitUntil: "load" });
      const cta = page.locator("main :is(.actions a, a.ui-action, button.ui-action)").first();
      await expect(cta).toBeVisible();
      // The header groups collapse into single tab stops once React has mounted.
      await hydrated(page.locator("header nav").first());
      await expect(page.locator('header [role="toolbar"] [tabindex="-1"]').first()).toBeAttached();
      let stops = 0;
      for (; stops < 60; stops += 1) {
        await page.keyboard.press("Tab");
        const state = await focusState(page);
        if (state) {
          expect(state.indicator, `focus indicator missing on ${state.tag} ${state.label}`).toBe(
            true,
          );
          // The skip link's visibility is covered by its own test above.
          if (!state.skipLink)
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

test("header groups use one tab stop each and arrow keys move inside them", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/about", { waitUntil: "load" });
  await hydrated(page.locator("header nav").first());
  const nav = page.getByRole("navigation", { name: "Main" });
  const toolbar = page.getByRole("toolbar", { name: "Language and display" });
  await expect(nav.locator('a[tabindex="0"]')).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "About" })).toHaveAttribute("tabindex", "0");
  await expect(toolbar.locator('[tabindex="0"]')).toHaveCount(1);
  await nav.getByRole("link", { name: "About" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(nav.getByRole("link", { name: "Work" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(nav.getByRole("link", { name: "Contact" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(nav.getByRole("link", { name: "About" })).toBeFocused();
  // Tab leaves the group in one press, and every control stays reachable by arrow keys.
  await page.keyboard.press("Tab");
  await expect(toolbar.locator(":focus")).toHaveCount(1);
  const reached = new Set<string>();
  for (let index = 0; index < 8; index += 1) {
    reached.add(
      await page.evaluate(
        () =>
          document.activeElement?.getAttribute("aria-label") ??
          document.activeElement?.textContent ??
          "",
      ),
    );
    await page.keyboard.press("ArrowRight");
  }
  expect(reached.size).toBeGreaterThanOrEqual(3);
});

for (const locale of locales) {
  test(`${locale} assistant dialog closes with Escape and returns focus to its launcher`, async ({
    page,
  }) => {
    test.slow();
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
      for (const { path: route } of siteRoutes) {
        const url = localePath(locale, route);
        test(`${url} reflows without horizontal scroll at ${zoom}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(url, { waitUntil: "load" });
          await expect(page.getByRole("main")).toBeVisible();
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          expect(overflow, `${url} overflows at ${zoom}`).toBeLessThanOrEqual(1);
        });
      }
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
