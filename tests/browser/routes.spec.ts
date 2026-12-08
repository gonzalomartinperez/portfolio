import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { hydrated } from "./hydration";

/**
 * WebKit reports a fetch that the reload cancelled (an RSC route prefetch or an analytics beacon)
 * as a page error ending in "due to access control checks". That is navigation noise, not a defect
 * of the page, so only those cancelled requests are ignored; every other page error still fails.
 */
const cancelledByReload =
  /(\?_rsc=[\w-]+|\/api\/v1\/analytics\/events) due to access control checks\.$/;

const routes = [
  "",
  "/about",
  "/work",
  "/work/filomena",
  "/work/pequeverso",
  "/stack",
  "/education",
  "/contact",
  "/cv",
];

type Theme = "dark" | "light";

/** Token-level checks: body, cards and transparent actions resolve the active theme's colours. */
async function expectThemeTokens(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const tokens = getComputedStyle(document.documentElement);
        const color = (name: string) => {
          const probe = document.createElement("span");
          probe.style.color = tokens.getPropertyValue(name);
          return probe.style.color;
        };
        const primary = color("--text-primary");
        const body = getComputedStyle(document.body);
        const cards = document.querySelectorAll('[data-slot="card"].bg-card');
        const actions = document.querySelectorAll("main .ui-action.text-foreground");
        const checks: [string, string, string][] = [
          ["body background", body.backgroundColor, color("--surface-void")],
          ["body color", body.color, primary],
          ...Array.from(cards).flatMap((card, index): [string, string, string][] => {
            const style = getComputedStyle(card);
            return [
              [`card ${index} background`, style.backgroundColor, color("--surface-raised")],
              [`card ${index} color`, style.color, primary],
            ];
          }),
          ...Array.from(actions).map((action, index): [string, string, string] => [
            `action ${index} color`,
            getComputedStyle(action).color,
            primary,
          ]),
        ];
        return checks
          .filter(([, actual, expected]) => actual !== expected)
          .map(([label, actual, expected]) => `${label}: ${actual} expected ${expected}`);
      }),
    )
    .toEqual([]);
}

/**
 * Waits until running animations have finished and a few frames have passed, so axe reads settled
 * styles. (Root cause of the former WebKit "stale heading colour" defect: the reduced-motion reset
 * used 1 ms transitions, which WebKit advanced only on rendering updates, leaving off-screen
 * headings on the previous theme colour for 4-14 s. The reset now disables transitions.)
 */
async function settleStyles(page: Page) {
  await page.evaluate(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
    for (let frame = 0; frame < 3; frame += 1)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

/** Axe (WCAG 2.1 AA) and horizontal overflow for the page in its current theme. */
async function expectAccessibleAndContained(page: Page, url: string, theme: Theme) {
  await settleStyles(page);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    })),
    `${url} in ${theme}: ${JSON.stringify(
      result.violations.flatMap(({ nodes }) =>
        nodes.slice(0, 3).map((node) => node.any.map((check) => check.data)),
      ),
    )}`,
  ).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  expect(overflow, `${url} overflows in ${theme}`).toBe(false);
}

async function openRoute(page: Page, url: string, route: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  if (route === "/education") {
    await expect(page.locator('ul[aria-labelledby="evidence"] [data-slot="card"]')).toHaveCount(2);
  }
}

/** Loads the page like a returning visitor: the pre-paint script applies the stored theme. */
async function reloadWithTheme(page: Page, theme: Theme) {
  await page.evaluate((value) => window.localStorage.setItem("theme", value), theme);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await hydrated(page.getByRole("banner"));
}

for (const locale of ["", "/es"]) {
  for (const route of routes) {
    const url = `${locale}${route}` || "/";
    test(`${url} is accessible, responsive and complete in both themes`, {
      tag: url === "/" ? "@journey" : [],
    }, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await openRoute(page, url, route);
      // Each theme is a fresh load, so one theme's defect cannot hide or cause the other's.
      for (const theme of ["dark", "light"] as const) {
        await reloadWithTheme(page, theme);
        await expectThemeTokens(page);
        await expectAccessibleAndContained(page, url, theme);
      }
      expect(errors.filter((message) => !cancelledByReload.test(message))).toEqual([]);
    });
  }
}

// A live dark-to-light switch must leave readable headings on every engine.
test("/ keeps heading contrast after a live switch from dark to light", {
  tag: "@journey",
}, async ({ page }) => {
  await openRoute(page, "/", "");
  await reloadWithTheme(page, "dark");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expectThemeTokens(page);
  await expectAccessibleAndContained(page, "/", "light");
});

test("keyboard users can skip navigation", { tag: "@journey" }, async ({ page }) => {
  await page.goto("/about");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("the portrait identity and icon endpoints are available", async ({ request }) => {
  const icon = await request.get("/icon.png");
  expect(icon.ok()).toBe(true);
  expect(icon.headers()["content-type"]).toContain("image/png");
  expect((await icon.body()).subarray(1, 4).toString()).toBe("PNG");
  expect((await request.get("/favicon.ico")).ok()).toBe(true);
});

test("content and the full catalogue work without JavaScript", { tag: "@journey" }, async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto("/stack");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("LangGraph", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("React", { exact: true }).first()).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "LangGraph", exact: true }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});
