import { expect, type Page, test } from "@playwright/test";

/** Counts WebGL context requests, including attempts that fail, from before any page script. */
async function countContexts(page: Page) {
  await page.addInitScript(() => {
    const counter = { contexts: 0 };
    (window as unknown as { __glContexts: typeof counter }).__glContexts = counter;
    const wrap = (proto: { getContext: (type: string, ...rest: unknown[]) => unknown }) => {
      const native = proto.getContext;
      proto.getContext = function (this: unknown, type: string, ...rest: unknown[]) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl")
          counter.contexts++;
        return native.call(this, type, ...rest);
      };
    };
    wrap(HTMLCanvasElement.prototype as never);
    if (typeof OffscreenCanvas !== "undefined") wrap(OffscreenCanvas.prototype as never);
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { __glContexts: { contexts: number } }).__glContexts.contexts,
    );
}

function trackTextures(page: Page) {
  const textures: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/images/solar-system/")) textures.push(pathname);
  });
  return textures;
}

const readingRoutes = [
  "/cv",
  "/education",
  "/contact",
  "/about",
  "/this-page-does-not-exist",
  "/work/this-project-does-not-exist",
];
const prefixes = ["", "/es"];

for (const prefix of prefixes) {
  for (const route of readingRoutes) {
    test(`${prefix || "/en"}${route} creates no WebGL context and requests no texture`, async ({
      page,
    }) => {
      const contexts = await countContexts(page);
      const textures = trackTextures(page);
      const poster: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/images/scene-poster-")) poster.push(pathname);
      });
      const response = await page.goto(`${prefix}${route}`);
      if (route.startsWith("/work/") || route.startsWith("/this-page"))
        expect(response?.status()).toBe(404);
      const field = page.locator("[data-ambient-field]");
      await expect(field).toHaveAttribute("data-scene-mode", "poster");
      await expect(field).toHaveAttribute("data-state", "static");
      // Give a late dynamic import or idle callback time to run before the counts are read.
      await page.waitForTimeout(2500);
      await expect(page.locator("canvas")).toHaveCount(0);
      expect(await contexts()).toBe(0);
      expect(textures).toEqual([]);
      expect(poster).toHaveLength(1);
      expect(poster[0]).toMatch(/scene-poster-dark-(desktop|mobile)\.avif$/);
    });
  }
}

test("the light theme poster loads instead of the dark one", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  const poster: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/images/scene-poster-")) poster.push(pathname);
  });
  await page.goto("/cv");
  await expect(page.locator("[data-ambient-field]")).toHaveAttribute("data-scene-mode", "poster");
  await expect.poll(() => poster.length).toBe(1);
  expect(poster[0]).toMatch(/scene-poster-light-(desktop|mobile)\.avif$/);
});

test("Home stays within two contexts and only one of them animates on a phone", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const contexts = await countContexts(page);
  await page.goto("/?solarDebug=1");
  const solar = page.locator("[data-solar-system]");
  await expect(solar).toHaveAttribute("data-renderer", "webgl", { timeout: 40_000 });
  await expect(page.locator("[data-scene]")).toHaveAttribute("data-mode", "running", {
    timeout: 40_000,
  });
  expect(await contexts()).toBeLessThanOrEqual(2);
  const frames = () =>
    page
      .locator("[data-solar-canvas]")
      .evaluate(
        (node) =>
          (
            node as HTMLCanvasElement & { getSolarDebugSnapshot(): { framesRendered: number } }
          ).getSolarDebugSnapshot().framesRendered,
      );
  const compact = (page.viewportSize()?.width ?? 0) < 640;
  const first = await frames();
  await page.waitForTimeout(1500);
  if (compact) expect(await frames()).toBe(first);
  else expect(await frames()).toBeGreaterThan(first);
});

test("the live scene is released when navigation enters a reading route", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 900, "The header links are in the mobile menu");
  test.setTimeout(90_000);
  await page.goto("/stack?solarDebug=1");
  const field = page.locator("[data-ambient-field]");
  await expect(field).toHaveAttribute("data-scene-mode", "live");
  await expect(field.locator("[data-solar-system]")).toHaveAttribute("data-renderer", "webgl", {
    timeout: 40_000,
  });
  await page
    .getByRole("navigation", { name: "Main", exact: true })
    .getByRole("link", { name: "CV", exact: true })
    .click();
  await expect(page).toHaveURL(/\/cv$/);
  await expect(field).toHaveAttribute("data-scene-mode", "poster");
  await expect(page.locator("canvas")).toHaveCount(0);
});
