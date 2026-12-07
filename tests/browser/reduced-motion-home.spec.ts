import { expect, test } from "@playwright/test";
import { highlightedTechnologyCatalog } from "../../content/technologies";
import { hydrated } from "./hydration";

// With reduced motion the tool carousel used to expand into a 158-tile grid: a home page about
// 27,000 px tall with every tile in the keyboard order. It is now a short list and a disclosure.
const heightBudget = { desktop: 9000, phone: 14000 };

for (const [path, name] of [
  ["/", "en"],
  ["/es", "es"],
] as const) {
  test(`${name} home stays compact with reduced motion and adds no catalogue tab stops`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path, { waitUntil: "load" });
    const section = page.locator("[data-tool-carousel]");
    await hydrated(section);
    await expect(section).toHaveAttribute("data-animated", "false");
    const all = section.locator("details[data-tool-all]");
    await expect(all).toBeAttached();
    await expect(all).not.toHaveAttribute("open", "");
    await expect(all.locator("summary")).toContainText(`(${highlightedTechnologyCatalog.length})`);

    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const budget = info.project.name === "desktop" ? heightBudget.desktop : heightBudget.phone;
    expect(height, `home is ${height}px tall`).toBeLessThanOrEqual(budget);

    // Collapsed: no catalogue link is focusable, only the summary and the stack link are.
    const stops = await section.evaluate(
      (element) =>
        Array.from(element.querySelectorAll<HTMLElement>("a[href], button, summary")).filter(
          (item) => item.getClientRects().length > 0 && item.tabIndex >= 0,
        ).length,
    );
    expect(stops).toBe(2);

    // Opening the disclosure reveals every tool inside a bounded, scrollable box.
    await all.locator("summary").click();
    await expect(all.locator("[data-tool-id]")).toHaveCount(highlightedTechnologyCatalog.length);
    const box = await all.locator("> div").evaluate((element) => element.clientHeight);
    expect(box).toBeLessThanOrEqual(32 * 16 + 1);
    const after = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(after - height).toBeLessThan(700);
  });
}
