import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "Keyboard traversal is a desktop contract");

for (const [route, skip] of [
  ["/work/filomena", "Skip diagram"],
  ["/es/work/filomena", "Omitir el diagrama"],
] as const) {
  test(`${route} diagram has one node tab stop, arrow navigation and a skip link`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    const figure = page.locator("figure", { has: page.locator(".react-flow") });
    await expect(figure.locator(".react-flow__node-architecture").first()).toBeVisible();
    const stops = await figure.evaluate(
      (element) =>
        [...element.querySelectorAll<HTMLElement>("button, a[href], [tabindex]")].filter(
          (item) => item.tabIndex >= 0 && !item.hasAttribute("disabled"),
        ).length,
    );
    expect(stops).toBeLessThanOrEqual(10);
    expect(
      await figure.locator(".react-flow__node-architecture button[tabindex='0']").count(),
    ).toBeLessThanOrEqual(1);
    expect(
      await figure.locator(".react-flow__node-architecture button[tabindex='-1']").count(),
    ).toBeGreaterThan(1);
    await expect(figure.locator("h3")).toHaveCount(1);

    const link = page.getByRole("link", { name: skip });
    await link.focus();
    await page.keyboard.press("Tab");
    const first = figure.locator(".react-flow__node-architecture button").first();
    await expect(first).toBeFocused();
    const firstId = await first.evaluate(
      (el) => el.closest<HTMLElement>(".react-flow__node")?.dataset.id,
    );
    await page.keyboard.press("ArrowRight");
    const second = await page.evaluate(
      () => document.activeElement?.closest<HTMLElement>(".react-flow__node")?.dataset.id,
    );
    expect(second).toBeTruthy();
    expect(second).not.toBe(firstId);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-diagram-end]")).toBeFocused();

    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-diagram-end]")).toBeFocused();
  });
}
