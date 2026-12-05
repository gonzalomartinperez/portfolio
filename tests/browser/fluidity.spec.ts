import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  evaluate,
  type Measurement,
  markdownSummary,
  type Ratchet,
  summarize,
  type Verdict,
} from "../../tools/fluidity-budget";

type Raw = { frameDeltas: number[]; loafDurations: number[]; interactionDurations: number[] };
type Probe = { start(): void; stop(): Raw; appRaf(): number };

// CPU throttle; CI uses the documented 4x. Overridable only to record provisional local baselines.
const throttle = Number(process.env.FLUIDITY_THROTTLE ?? 4);
const ratchet = JSON.parse(readFileSync("ratchets/fluidity.json", "utf8")) as Ratchet;

async function installProbe(page: Page) {
  await page.addInitScript(() => {
    const nativeRaf = window.requestAnimationFrame.bind(window);
    let appCalls = 0;
    // Count animation loops owned by the page; the sampler below uses the native function.
    window.requestAnimationFrame = (callback) => {
      appCalls += 1;
      return nativeRaf(callback);
    };
    let raw = {
      frameDeltas: [] as number[],
      loafDurations: [] as number[],
      interactionDurations: [] as number[],
    };
    const interactions = new Map<number, number>();
    let running = false;
    let last = 0;
    const loop = (now: number) => {
      if (!running) return;
      if (last) raw.frameDeltas.push(now - last);
      last = now;
      nativeRaf(loop);
    };
    const observers: { observer: PerformanceObserver; handle: (e: PerformanceEntry) => void }[] =
      [];
    const observe = (type: string, handle: (entry: PerformanceEntry) => void, extra = {}) => {
      try {
        const observer = new PerformanceObserver((list) => {
          if (running) for (const entry of list.getEntries()) handle(entry);
        });
        observer.observe({ type, buffered: false, ...extra });
        observers.push({ observer, handle });
      } catch {
        // The entry type is unsupported; the metric stays empty.
      }
    };
    observe("long-animation-frame", (entry) => raw.loafDurations.push(entry.duration));
    observe(
      "event",
      (entry) => {
        const id = (entry as PerformanceEventTiming).interactionId;
        if (id) interactions.set(id, Math.max(interactions.get(id) ?? 0, entry.duration));
      },
      { durationThreshold: 16 },
    );
    // A hidden tab pauses rAF; do not count the gap as one giant frame.
    document.addEventListener("visibilitychange", () => {
      last = 0;
    });
    (window as unknown as { __fluidity: Probe }).__fluidity = {
      start() {
        raw = { frameDeltas: [], loafDurations: [], interactionDurations: [] };
        interactions.clear();
        appCalls = 0;
        last = 0;
        running = true;
        nativeRaf(loop);
      },
      stop() {
        // Flush entries the observers have not delivered yet before the window closes.
        for (const { observer, handle } of observers)
          for (const entry of observer.takeRecords()) handle(entry);
        running = false;
        raw.interactionDurations = [...interactions.values()];
        return raw;
      },
      appRaf: () => appCalls,
    };
  });
}

async function measure(page: Page, action: () => Promise<void>): Promise<Raw & { appRaf: number }> {
  await page.evaluate(() => (window as unknown as { __fluidity: Probe }).__fluidity.start());
  await action();
  return page.evaluate(() => {
    const probe = (window as unknown as { __fluidity: Probe }).__fluidity;
    return { ...probe.stop(), appRaf: probe.appRaf() };
  });
}

// Page-side wait: poll the page clock instead of sleeping in the test runner.
async function settle(page: Page, ms = 400) {
  const deadline = await page.evaluate((delay) => performance.now() + delay, ms);
  await page.waitForFunction((target) => performance.now() >= target, deadline, {
    polling: 50,
    timeout: ms + 60_000,
  });
}

for (const lane of ["full", "reduced"] as const) {
  test.describe(`fluidity ${lane} motion`, () => {
    test.use({ reducedMotion: lane === "reduced" ? "reduce" : "no-preference" });

    test(`frames, long animation frames and INP stay inside the ratchet (${lane})`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      await installProbe(page);
      const scenarios: Record<string, Measurement> = {};
      const appRaf: Record<string, number> = {};
      const record = (name: string, raw: Raw & { appRaf: number }) => {
        scenarios[name] = summarize(raw);
        appRaf[name] = raw.appRaf;
      };

      await page.goto("/");
      await expect(page.locator("[data-scene]")).toBeVisible();
      await settle(page, 1_000);
      record(
        "hero",
        await measure(page, async () => {
          for (const fraction of [0.25, 0.5, 0.75, 1, 0.5, 0]) {
            await page.evaluate((value) => scrollTo(0, innerHeight * value), fraction);
            await settle(page, 350);
          }
        }),
      );

      if (lane === "reduced") {
        // Idle window: a static hero must not keep a page-owned animation loop alive.
        await page.evaluate(() => scrollTo(0, 0));
        await settle(page);
        const idle = await measure(page, () => settle(page, 2_000));
        appRaf.idle = idle.appRaf;
      }

      record(
        "routes",
        await measure(page, async () => {
          await page.locator('a[href="/work"]:visible').first().click();
          await expect(page).toHaveURL(/\/work$/);
          await settle(page);
          await page.locator('a[href="/work/filomena"]:visible').first().click();
          await expect(page).toHaveURL(/\/work\/filomena$/);
          await settle(page);
          await page.goBack();
          await expect(page).toHaveURL(/\/work$/);
          await settle(page);
        }),
      );

      // Hard navigations reset the page-side probe, so each interaction is measured in place.
      const raws: Raw[] = [];
      const step = async (action: () => Promise<void>) => {
        await page.evaluate(() => (window as unknown as { __fluidity: Probe }).__fluidity.start());
        await action();
        raws.push(
          await page.evaluate(() => (window as unknown as { __fluidity: Probe }).__fluidity.stop()),
        );
      };
      await page.goto("/");
      await step(async () => {
        await page.getByRole("button", { name: /^Switch to (light|dark) theme$/ }).click();
        await settle(page);
      });
      await step(async () => {
        await page.locator('a[hreflang="es"]:visible').first().click();
        await expect(page).toHaveURL(/\/es/);
        await settle(page);
      });
      await page.goto("/stack");
      await installReady(page);
      await step(async () => {
        await page.getByRole("searchbox").fill("LangGraph");
        await page
          .getByRole("combobox", { name: "Category", exact: true })
          .selectOption("applied-ai");
        await settle(page);
      });
      await page.goto("/work/filomena");
      await installReady(page);
      await step(async () => {
        await page
          .getByRole("link", { name: /^Enlarge:/ })
          .first()
          .click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("Escape");
        await settle(page);
      });
      await page.goto("/");
      await installReady(page);
      await step(async () => {
        await page.getByRole("button", { name: "Interact with Gonzalo’s avatar" }).click();
        await settle(page);
      });
      record("interactions", {
        frameDeltas: raws.flatMap((raw) => raw.frameDeltas),
        loafDurations: raws.flatMap((raw) => raw.loafDurations),
        interactionDurations: raws.flatMap((raw) => raw.interactionDurations),
        appRaf: 0,
      });

      for (const [name, value] of Object.entries(scenarios))
        expect(value.frames, `${name}: probe sampled frames`).toBeGreaterThanOrEqual(5);
      expect(
        raws.flatMap((raw) => raw.interactionDurations).length,
        "interactions: at least one Event Timing interaction",
      ).toBeGreaterThanOrEqual(1);

      mkdirSync(".artifacts/fluidity", { recursive: true });
      writeFileSync(
        `.artifacts/fluidity/${lane}.json`,
        `${JSON.stringify({ lane, throttle, scenarios, appRaf, recordedAt: new Date().toISOString() }, null, 2)}\n`,
      );

      const failures: string[] = [];
      const rows: { key: string; measured: Measurement; verdict: Verdict }[] = [];
      for (const [name, value] of Object.entries(scenarios)) {
        const key = `${lane}/${name}`;
        const verdict = evaluate(key, value, ratchet, new Date().toISOString().slice(0, 10));
        rows.push({ key, measured: value, verdict });
        failures.push(...verdict.failures);
        for (const warning of verdict.warnings)
          test.info().annotations.push({ type: "fluidity-threshold", description: warning });
      }
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(
          process.env.GITHUB_STEP_SUMMARY,
          `### Fluidity (${lane} lane, ${throttle}x CPU)\n\n${markdownSummary(rows)}\n`,
        );
      // Hard failures: functional errors above, the idle rAF budget below, and ratchet regressions
      // (none until a baseline is recorded). Threshold misses and missing baselines only warn.
      expect(failures, "fluidity regressed beyond the ratchet").toEqual([]);
      if (lane === "reduced") {
        // Small budget: a handful of one-shot callbacks is fine, a continuous loop is not.
        expect(appRaf.idle, "page-owned rAF callbacks in 2 s idle").toBeLessThanOrEqual(10);
      }
    });
  });
}

// A hard navigation recreates the page-side probe through the init script; wait for it.
async function installReady(page: Page) {
  await page.waitForFunction(() => "__fluidity" in window);
  await expect(page.locator("main")).toBeVisible();
  await settle(page, 600);
}
