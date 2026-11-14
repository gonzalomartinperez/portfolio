import { expect, test } from "@playwright/test";
import { answer, fixture, open } from "../helpers/assistant-fixture";
import {
  allBlocks,
  unknownBlock,
  unsafeMarker,
  webVersusFirstPartyBlocks,
} from "../helpers/sse-blocks";
import { planScenario } from "../helpers/sse-scenarios";

// PF-M2-X: red tests for typed-block rendering (widget plan section 14, experience plan 4.3).
// Every test is `test.fail()` until PF-M5-X. Today the widget ignores `blocks` and renders only
// the legacy content, so each fails on its positive expectation (a block that must render does
// not). The negative halves (no raw HTML, no remote request) already hold and keep guarding
// the M5 build once the test.fail() calls are removed. Nightly desktop project only.
test.describe("@widget blocks", () => {
  test.skip(({ isMobile }) => isMobile, "desktop project only");

  async function ask(page: Parameters<typeof fixture>[0], blocks: object[]) {
    await fixture(
      page,
      "complete",
      0,
      planScenario("normal", { content: answer, citations: [], blocks }),
    );
    await open(page);
    await page.locator("#question").fill("What has Gonzalo built?");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
  }

  test("unknown block type renders nothing and never raw HTML, known blocks still render", async ({
    page,
  }) => {
    test.fail(true, "PF-M5-X: blocks are not rendered yet, so the notice block is missing");
    await ask(page, [...allBlocks(), unknownBlock]);
    const widget = page.locator("#portfolio-assistant");
    await expect(widget.locator('[role="note"]')).toHaveCount(1); // the notice block
    await expect(widget.locator("details")).toHaveCount(1); // fundamentos, collapsed
    await expect(widget).not.toContainText("RAW-HTML-MARKER");
    await expect(widget.locator("img[src='x'], b")).toHaveCount(0);
    expect(
      await page.evaluate(
        (key) => (window as unknown as Record<string, unknown>)[key],
        unsafeMarker,
      ),
    ).toBeUndefined();
  });

  test("web citations show a Web badge and host, first-party ones do not", async ({ page }) => {
    test.fail(true, "PF-M5-X: citation blocks are not rendered yet");
    await ask(page, webVersusFirstPartyBlocks());
    const web = page.locator("#portfolio-assistant a[href='https://nextjs.org/docs']");
    await expect(web).toContainText("Web");
    await expect(web).toContainText("nextjs.org");
    await expect(web).toHaveAttribute("rel", /noopener noreferrer/);
    await expect(web).toHaveAttribute("referrerpolicy", "no-referrer");
    const firstParty = page.locator("#portfolio-assistant li", { hasText: "Professional profile" });
    await expect(firstParty).not.toContainText("Web");
  });

  test("icons are local: no remote favicon or third-party request, unknown icon falls back", async ({
    page,
  }) => {
    test.fail(true, "PF-M5-X: citation icons are not rendered yet");
    const remote: string[] = [];
    const first = new Set(["127.0.0.1", "localhost", "assistant.gonzalomartinperez.com"]);
    page.on("request", (request) => {
      const { hostname } = new URL(request.url());
      if (!first.has(hostname)) remote.push(request.url());
    });
    await ask(page, webVersusFirstPartyBlocks());
    const links = page.locator("#portfolio-assistant ol a");
    await expect(links).toHaveCount(3);
    for (const link of await links.all()) {
      await expect(link.locator("svg")).toHaveCount(1); // local glyph, generic for unknown ids
      await expect(link.locator("img")).toHaveCount(0);
    }
    expect(remote.filter((url) => /favicon|s2\/|icon/i.test(url))).toEqual([]);
    expect(remote).toEqual([]);
  });
});
