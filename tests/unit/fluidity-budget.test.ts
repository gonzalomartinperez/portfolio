import assert from "node:assert/strict";
import { test } from "vitest";
import {
  buildBaseline,
  collectRuns,
  defaultThresholds,
  enforcementDate,
  evaluate,
  type Measurement,
  markdownSummary,
  percentile,
  type Ratchet,
  regressions,
  summarize,
  thresholdMisses,
} from "../../tools/fluidity-budget.ts";

const good: Measurement = {
  frames: 100,
  frameP95Ms: 16.7,
  frameP99Ms: 20,
  loafOver100: 0,
  loafMaxMs: 0,
  inpMaxMs: 80,
  inpP98Ms: 80,
};

const ratchet = (mode: "warn" | "enforce", baseline: Measurement = good): Ratchet => ({
  version: 1,
  mode,
  warnSince: "2026-11-14",
  enforceAfterDays: 14,
  thresholds: defaultThresholds,
  tolerance: { frameRatio: 1.25, frameSlackMs: 2, loafExtra: 1, inpRatio: 1.25, inpSlackMs: 16 },
  baseline: { source: "test", note: "", measured: { "full/hero": baseline } },
});

test("percentile uses nearest rank and tolerates empty input", () => {
  assert.equal(percentile([], 0.95), 0);
  assert.equal(percentile([5, 1, 3, 2, 4], 0.95), 5);
  assert.equal(percentile([5, 1, 3, 2, 4], 0.5), 3);
});

test("summarize counts only long animation frames above 100 ms", () => {
  const result = summarize({
    frameDeltas: [16, 17, 50],
    loafDurations: [100, 101, 240],
    interactionDurations: [40, 120],
  });
  assert.equal(result.frames, 3);
  assert.equal(result.loafOver100, 2);
  assert.equal(result.loafMaxMs, 240);
  assert.equal(result.inpMaxMs, 120);
  assert.equal(
    summarize({ frameDeltas: [], loafDurations: [], interactionDurations: [] }).loafMaxMs,
    0,
  );
});

test("thresholds report every miss and accept the boundary", () => {
  assert.deepEqual(thresholdMisses(good, defaultThresholds), []);
  assert.deepEqual(
    thresholdMisses({ ...good, frameP95Ms: 20, frameP99Ms: 33, inpMaxMs: 150 }, defaultThresholds),
    [],
  );
  assert.equal(
    thresholdMisses(
      { ...good, frameP95Ms: 21, frameP99Ms: 34, loafOver100: 1, inpMaxMs: 151 },
      defaultThresholds,
    ).length,
    4,
  );
});

test("regressions allow the tolerance and flag anything beyond it", () => {
  const tolerance = ratchet("warn").tolerance;
  assert.deepEqual(regressions({ ...good, frameP95Ms: 20.8, loafOver100: 1 }, good, tolerance), []);
  const found = regressions(
    { ...good, frameP95Ms: 22, frameP99Ms: 40, loafOver100: 2, inpMaxMs: 130 },
    good,
    tolerance,
  );
  assert.equal(found.length, 4);
});

test("warn mode keeps threshold misses as warnings and fails only regressions", () => {
  const slow = { ...good, frameP95Ms: 40, frameP99Ms: 60 };
  const known = evaluate("full/hero", slow, ratchet("warn", slow), "2026-11-20");
  assert.deepEqual(known.failures, []);
  assert.equal(known.warnings.length, 2);
  const worse = evaluate(
    "full/hero",
    { ...slow, frameP95Ms: 80 },
    ratchet("warn", slow),
    "2026-11-20",
  );
  assert.equal(worse.failures.length, 1);
});

test("enforcement starts warnSince plus enforceAfterDays", () => {
  assert.equal(enforcementDate(ratchet("warn")), "2026-11-28");
});

test("enforce mode fails threshold misses only after the warn window", () => {
  const slow = { ...good, loafOver100: 3 };
  assert.equal(
    evaluate("full/hero", slow, ratchet("enforce", slow), "2026-11-28").failures.length,
    1,
  );
  assert.equal(
    evaluate("full/hero", slow, ratchet("enforce", slow), "2026-11-20").failures.length,
    0,
  );
});

test("a missing baseline warns in warn mode and fails in enforce mode", () => {
  const warned = evaluate("reduced/other", good, ratchet("warn"), "2026-11-20");
  assert.deepEqual(warned.failures, []);
  assert.match(warned.warnings.join(), /no baseline recorded/);
  const enforced = evaluate("reduced/other", good, ratchet("enforce"), "2026-11-28");
  assert.match(enforced.failures.join(), /no baseline recorded/);
});

test("mixed baselined and unbaselined keys are judged independently", () => {
  const slow = { ...good, frameP95Ms: 90 };
  const config = ratchet("warn");
  const known = evaluate("full/hero", slow, config, "2026-11-20");
  const unknown = evaluate("full/routes", slow, config, "2026-11-20");
  assert.equal(known.failures.length, 1);
  assert.deepEqual(unknown.failures, []);
  assert.equal(unknown.warnings.length, 2);
});

test("record flattens lane artifacts into a baseline and keeps the rest of the ratchet", () => {
  const runs = collectRuns([
    { lane: "full", scenarios: { hero: good } },
    { lane: "reduced", scenarios: { hero: good, routes: good } },
  ]);
  assert.deepEqual(Object.keys(runs), ["full/hero", "reduced/hero", "reduced/routes"]);
  const next = buildBaseline(runs, ratchet("warn"), "ci-nightly", "run 1");
  assert.equal(next.baseline.source, "ci-nightly");
  assert.equal(next.mode, "warn");
  assert.equal(next.baseline.measured["full/hero"], good);
  assert.throws(() => collectRuns([{ scenarios: { hero: good } }]), /no lane/);
  assert.throws(() => collectRuns([]), /No fluidity measurements/);
});

test("the step summary lists status per scenario", () => {
  const table = markdownSummary([
    { key: "full/hero", measured: good, verdict: { failures: [], warnings: [] } },
    { key: "full/routes", measured: good, verdict: { failures: ["x"], warnings: [] } },
  ]);
  assert.match(table, /\| full\/hero \|.*\| ok \|/);
  assert.match(table, /FAIL: x/);
});
