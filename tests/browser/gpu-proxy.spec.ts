import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { summarize } from "../../tools/gpu-proxy";

type Raw = { frameDeltas: number[]; loafDurations: number[] | null };

// The hero has no tier override yet (tiers arrive with hero v2, hero-particles.md section 7), so the
// lane records `auto`. When a QA override exists, list the forced tiers here, for example "1,2".
const tiers = (process.env.GPU_PROXY_TIERS ?? "auto").split(",").map((tier) => tier.trim());
const throttle = Number(process.env.GPU_PROXY_THROTTLE ?? 4);

async function installProbe(page: Page) {
  await page.addInitScript(() => {
    const nativeRaf = window.requestAnimationFrame.bind(window);
    let frameDeltas: number[] = [];
    let loafDurations: number[] | null = null;
    let running = false;
    let last = 0;
    const loop = (now: number) => {
      if (!running) return;
      if (last) frameDeltas.push(now - last);
      last = now;
      nativeRaf(loop);
    };
    let observer: PerformanceObserver | undefined;
    // WebKit has no Long Animation Frame API: record null instead of an empty (passing) list.
    if (PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame")) {
      observer = new PerformanceObserver((list) => {
        if (running) for (const entry of list.getEntries()) loafDurations?.push(entry.duration);
      });
      observer.observe({ type: "long-animation-frame", buffered: false });
    }
    document.addEventListener("visibilitychange", () => {
      last = 0;
    });
    (window as unknown as { __gpuProxy: object }).__gpuProxy = {
      start() {
        frameDeltas = [];
        loafDurations = observer ? [] : null;
        last = 0;
        running = true;
        nativeRaf(loop);
      },
      stop(): Raw {
        if (observer)
          for (const entry of observer.takeRecords()) loafDurations?.push(entry.duration);
        running = false;
        return { frameDeltas, loafDurations };
      },
    };
  });
}

// Page-side wait: poll the page clock instead of sleeping in the test runner.
async function settle(page: Page, ms: number) {
  const deadline = await page.evaluate((delay) => performance.now() + delay, ms);
  await page.waitForFunction((target) => performance.now() >= target, deadline, {
    polling: 50,
    timeout: ms + 60_000,
  });
}

for (const tier of tiers) {
  test(`hero scroll frame p95 and LoAF (${tier})`, async ({ page }, info) => {
    const chromium = info.project.name.endsWith("chromium");
    if (chromium) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    }
    await installProbe(page);
    await page.goto("/");
    await expect(page.locator("[data-scene]")).toBeVisible();
    await settle(page, 1_000);
    // Median of three scroll passes by frame p95 keeps one noisy pass from deciding a release.
    const passes: ReturnType<typeof summarize>[] = [];
    for (let pass = 0; pass < 3; pass += 1) {
      await page.evaluate(() =>
        (window as unknown as { __gpuProxy: { start(): void } }).__gpuProxy.start(),
      );
      for (const fraction of [0.25, 0.5, 0.75, 1, 0.5, 0]) {
        await page.evaluate((value) => scrollTo(0, innerHeight * value), fraction);
        await settle(page, 350);
      }
      const raw = await page.evaluate(() =>
        (window as unknown as { __gpuProxy: { stop(): Raw } }).__gpuProxy.stop(),
      );
      passes.push(summarize(raw.frameDeltas, raw.loafDurations));
    }
    passes.sort((a, b) => a.frameP95Ms - b.frameP95Ms);
    const measured = passes[1] ?? passes[0];
    if (!measured) throw new Error("no gpu-proxy passes ran");
    expect(measured.frames, "sampled frames").toBeGreaterThanOrEqual(5);
    const key = `${info.project.name}/${tier}`;
    mkdirSync(".artifacts/gpu-proxy", { recursive: true });
    writeFileSync(
      `.artifacts/gpu-proxy/${info.project.name}-${tier}.json`,
      `${JSON.stringify({ key, measured, throttle: chromium ? throttle : null, tierForced: tier !== "auto", recordedAt: new Date().toISOString() }, null, 2)}\n`,
    );
  });
}
