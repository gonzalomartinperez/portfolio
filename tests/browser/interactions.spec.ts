import { expect, test } from "@playwright/test";
import { setDocumentHidden } from "./document-visibility";
import { hydrated } from "./hydration";

for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
  test(`the scene reproduces its ${progress} checkpoint`, async ({ page }, info) => {
    await page.goto(`/?sceneProgress=${progress}&sceneTime=0`);
    const scene = page.locator("[data-scene]");
    await expect(scene).toHaveAttribute("data-mode", "running");
    await expect
      .poll(async () => Number(await scene.getAttribute("data-scene-progress")))
      .toBe(progress);
    if (progress >= 0.75) {
      const glyphs = scene.locator(".scene-logo img, .scene-logo svg");
      expect(await glyphs.count()).toBeGreaterThan(0);
      for (const glyph of await glyphs.all()) await expect(glyph).toBeVisible();
    }
    await page.screenshot({ path: info.outputPath(`scene-${progress}.png`) });
  });
}

test("hidden-tab suspension and reduced motion leave content available", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
  await setDocumentHidden(page, true);
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
  const pausedProgress = await page.locator("[data-scene]").getAttribute("data-scene-progress");
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(page.locator("[data-scene]")).toHaveAttribute(
    "data-scene-progress",
    pausedProgress ?? "",
  );
  await setDocumentHidden(page, false);
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "static");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const still = page.locator('svg[viewBox="-1.1 -1.1 2.2 2.2"]');
  await expect(still).toBeVisible();
  await expect(still.locator("path")).toHaveCount(32);
  expect(
    await still
      .locator("path")
      .evaluateAll((paths) =>
        paths.reduce(
          (count, path) => count + (path.getAttribute("d")?.match(/M/g)?.length ?? 0),
          0,
        ),
      ),
  ).toBe(1000);
  for (const theme of ["dark", "light"]) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await still.screenshot({ path: info.outputPath(`static-${theme}.png`) });
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
});

test("native scrolling reverses the scene without replacing the canvas", async ({ page }) => {
  await page.goto("/");
  const scene = page.locator("[data-scene]");
  await expect(scene).toHaveAttribute("data-mode", "running");
  const canvas = await scene.locator("canvas").elementHandle();
  await page.evaluate(() => window.scrollTo(0, innerHeight));
  await expect
    .poll(async () => Number(await scene.getAttribute("data-scene-progress")))
    .toBeGreaterThan(0.1);
  expect((await scene.locator("canvas").boundingBox())?.y).toBeGreaterThanOrEqual(-1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect
    .poll(async () => Number(await scene.getAttribute("data-scene-progress")))
    .toBeLessThan(0.01);
  expect(await canvas?.evaluate((element) => element.isConnected)).toBe(true);
});

test("catalogue search and categories preserve a recoverable empty state", {
  tag: "@journey",
}, async ({ page }) => {
  await page.goto("/stack");
  const results = page.locator("#technology-results");
  const search = page.getByRole("searchbox", { name: "Search technologies", exact: true });
  await hydrated(search);
  await search.fill("LangGraph");
  await expect(results.getByRole("heading", { name: "LangGraph", exact: true })).toBeVisible();
  await expect(results.getByRole("heading", { name: "React", exact: true })).toHaveCount(0);
  await search.fill("MCP");
  await expect(
    results.getByRole("heading", { name: "Model Context Protocol", exact: true }),
  ).toBeVisible();
  await search.fill("a-technology-that-does-not-exist");
  await expect(results.locator("li[id^='tech-']")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters", exact: true }).first().click();
  await expect(results.getByRole("heading", { name: "React", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("applied-ai");
  await expect(results.getByRole("heading", { name: "LangGraph", exact: true })).toBeVisible();
  await expect(results.getByRole("heading", { name: "React", exact: true })).toHaveCount(0);
});

test("WebGL unavailability preserves the static scene and technology links", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
  await page.goto("/");
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "static");
  await expect(page.getByRole("link", { name: "LangGraph", exact: true }).first()).toBeVisible();
});

test("gallery enlargement supports Escape and restores focus", { tag: "@journey" }, async ({
  page,
}) => {
  await page.goto("/work/filomena");
  const trigger = page.getByRole("link", { name: /^Enlarge:/ }).first();
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const firstImage = await page.getByRole("dialog").locator("img").getAttribute("src");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog").locator("img")).not.toHaveAttribute(
    "src",
    firstImage ?? "",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("lightbox stays inside the active gallery filter", async ({ page }) => {
  await page.goto("/work/filomena");
  await page.getByRole("button", { name: "Exam preparation" }).click();
  const triggers = page.getByRole("link", { name: /^Enlarge:/ });
  const visible = await triggers.evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).getAttribute("href")),
  );
  expect(visible.length).toBeGreaterThan(1);
  await triggers.first().click();
  // The lightbox loads on first use: keys pressed before it mounts would go to the page.
  await expect(page.getByRole("dialog")).toBeVisible();
  const image = page.getByRole("dialog").locator("img");
  const endsWith = (path: string | null | undefined) =>
    new RegExp(`${(path ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  for (let step = 1; step <= visible.length; step += 1) {
    await page.keyboard.press("ArrowRight");
    await expect(image).toHaveAttribute("src", endsWith(visible[step % visible.length]));
  }
  await page.keyboard.press("ArrowLeft");
  await expect(image).toHaveAttribute("src", endsWith(visible.at(-1)));
});

test("real WebGL context loss preserves content and recovers", async ({ page }) => {
  await page.goto("/");
  const scene = page.locator("[data-scene]");
  await expect(scene).toHaveAttribute("data-mode", "running");
  const extension = await scene
    .locator("canvas")
    .evaluateHandle((canvas: HTMLCanvasElement) =>
      canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context"),
    );
  expect(await extension.evaluate((value) => Boolean(value))).toBe(true);
  await extension.evaluate((value) => value?.loseContext());
  await expect(scene).toHaveAttribute("data-mode", "static");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await extension.evaluate((value) => value?.restoreContext());
  await expect(scene).toHaveAttribute("data-mode", "running");
  await extension.dispose();
});

test("client navigation mounts only one scene and releases the previous canvas", {
  tag: "@journey",
}, async ({ page }) => {
  await page.goto("/");
  for (let visit = 0; visit < 3; visit += 1) {
    const scene = page.locator("[data-scene]");
    await expect(scene).toHaveAttribute("data-mode", "running");
    await expect(scene.locator("canvas")).toHaveCount(1);
    const oldCanvas = await scene.locator("canvas").elementHandle();
    await page.locator("header").getByRole("link", { name: "Work", exact: true }).click();
    await expect(scene).toHaveCount(0);
    expect(await oldCanvas?.evaluate((element) => element.isConnected)).toBe(false);
    await page.locator("header a[href='/']").first().click();
  }
  await expect(page.locator("[data-scene]")).toHaveCount(1);
});

test("hero scene code is not requested on an unrelated direct navigation", async ({ page }) => {
  const { readFileSync } = await import("node:fs");
  const report: { heroEntryFiles: string[] } = JSON.parse(
    readFileSync(".next/scene-budget.json", "utf8"),
  );
  expect(report.heroEntryFiles.length).toBeGreaterThan(0);
  const sceneRequests: string[] = [];
  page.on("request", (request) => {
    if (report.heroEntryFiles.some((file) => request.url().endsWith(file)))
      sceneRequests.push(request.url());
  });
  await page.goto("/education");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("main").scrollIntoViewIfNeeded();
  expect(sceneRequests).toEqual([]);
});

test("every catalogue entry has a logo or a labelled-context illustration", async ({ page }) => {
  await page.goto("/stack");
  const entries = page.locator("#technology-results li[id^='tech-']");
  expect(await entries.count()).toBeGreaterThan(100);
  await expect
    .poll(() =>
      entries.evaluateAll((items) =>
        items
          .filter((item) => {
            const heading = item.querySelector("h3");
            const bounds = heading?.getBoundingClientRect();
            return (
              !heading ||
              !bounds?.width ||
              !bounds.height ||
              getComputedStyle(heading).visibility !== "visible" ||
              item.querySelectorAll("svg, img").length !== 1
            );
          })
          .map((item) => item.id),
      ),
    )
    .toEqual([]);
  await expect(page.locator("#tech-rag [data-representation='illustration']")).toHaveCount(1);
  await page.goto("/");
  await expect(
    page
      .locator('section[aria-labelledby="technology-heading"] > div')
      .getByRole("link", { name: "LangGraph", exact: true }),
  ).toHaveAttribute("href", "/stack#tech-langgraph");
});

test("the layout reflows at a 200 percent text scale", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
});

test("short mobile viewports omit motion controls and use a static landscape fallback", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/");
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running");
  await expect(page.getByRole("button", { name: "Pause animation", exact: true })).toHaveCount(0);
  await expect(page.locator("[data-motion-toggle]")).toHaveCount(0);
  const launcher = await page.getByRole("button", { name: "Ask AI", exact: true }).boundingBox();
  expect(launcher).not.toBeNull();
  expect((launcher?.y ?? -1) + (launcher?.height ?? 0)).toBeLessThanOrEqual(700);
  expect(launcher?.y).toBeGreaterThanOrEqual(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "static");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
