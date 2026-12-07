import { expect, test } from "@playwright/test";
import { highlightedTechnologyCatalog } from "../../content/technologies";
import { hydrated } from "./hydration";

// With reduced motion the tool carousel used to expand into a 158-tile grid: a home page about
// 27,000 px tall with every tile in the keyboard order. It is now a short list and a disclosure.
const heightBudget = { desktop: 12000, phone: 12000 };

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

    // Collapsed: real Tab presses from the section heading reach only the summary and the stack link.
    await section.getByRole("heading", { level: 2 }).evaluate((heading) => {
      heading.setAttribute("tabindex", "-1");
      (heading as HTMLElement).focus();
    });
    const visited: string[] = [];
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press("Tab");
      const inside = await section.evaluate((element) => element.contains(document.activeElement));
      if (!inside) break;
      visited.push(await page.evaluate(() => document.activeElement?.tagName ?? ""));
    }
    expect(visited).toEqual(["SUMMARY", "A"]);

    // Opening the disclosure reveals every tool inside a bounded, scrollable box.
    await all.locator("summary").click();
    await expect(all.locator("[data-tool-id]")).toHaveCount(highlightedTechnologyCatalog.length);
    const box = await all.locator("> div").evaluate((element) => element.clientHeight);
    expect(box).toBeLessThanOrEqual(32 * 16 + 1);
    const after = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(after - height).toBeLessThan(700);
  });
}
