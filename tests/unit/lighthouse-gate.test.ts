import assert from "node:assert/strict";
import { test } from "vitest";
import {
  type Budgets,
  evaluateBudgets,
  evaluateGate,
  evaluateRegressions,
  loopbackOrigin,
  type Metrics,
  median,
  medianMetrics,
  metricsFromLhr,
  type Noise,
  parseArgs,
  type Ratchet,
  runsForLane,
} from "../../tools/lighthouse-gate.ts";

const budgets: Budgets = {
  perfMin: 0.9,
  a11yMin: 1,
  bpMin: 0.95,
  seoMin: 0.95,
  lcpMaxMs: 2000,
  clsMax: 0.05,
  tbtMaxMs: 200,
};
const noise: Noise = {
  perfDrop: 0.05,
  a11yDrop: 0.01,
  bpDrop: 0.05,
  seoDrop: 0.05,
  lcpRatio: 0.15,
  tbtRatio: 0.25,
  clsRise: 0.02,
};
const good: Metrics = { perf: 0.95, a11y: 1, bp: 1, seo: 1, lcp: 1500, cls: 0, tbt: 100 };
const poor: Metrics = { perf: 0.4, a11y: 1, bp: 1, seo: 1, lcp: 6000, cls: 0, tbt: 900 };

function ratchet(mode: "warn" | "enforce", baseline: Metrics): Ratchet {
  return {
    version: 1,
    mode,
    warnSince: "2026-11-14",
    source: "test",
    tool: "lighthouse 13.5.0",
    date: "2026-11-14",
    runs: { no3d: 5 },
    budgets,
    noise,
    baseline: { no3d: { "/": baseline } },
  };
}

test("median handles odd, even and unsorted lists", () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
  assert.throws(() => median([]));
});

test("medianMetrics takes the median of each metric independently", () => {
  const runs = [
    { ...good, perf: 0.5, lcp: 3000 },
    { ...good, perf: 0.9, lcp: 1000 },
    { ...good, perf: 0.7, lcp: 2000 },
  ];
  const result = medianMetrics(runs);
  assert.equal(result.perf, 0.7);
  assert.equal(result.lcp, 2000);
});

test("budgets pass at the limit and report every miss beyond it", () => {
  assert.deepEqual(
    evaluateBudgets({ ...good, perf: 0.9, lcp: 2000, tbt: 200, cls: 0.05 }, budgets),
    [],
  );
  const misses = evaluateBudgets(poor, budgets);
  assert.equal(misses.length, 3);
  assert.match(misses.join("\n"), /performance/);
  assert.match(misses.join("\n"), /LCP/);
  assert.match(misses.join("\n"), /TBT/);
  assert.equal(evaluateBudgets({ ...good, a11y: 0.99 }, budgets).length, 1);
});

test("regressions are tolerated inside the noise margin and flagged beyond it", () => {
  assert.deepEqual(
    evaluateRegressions({ ...good, perf: 0.9, lcp: 1500 * 1.15, tbt: 125, cls: 0.02 }, good, noise),
    [],
  );
  assert.equal(evaluateRegressions({ ...good, perf: 0.89 }, good, noise).length, 1);
  assert.equal(evaluateRegressions({ ...good, lcp: 1800 }, good, noise).length, 1);
  assert.equal(evaluateRegressions({ ...good, cls: 0.03 }, good, noise).length, 1);
  assert.equal(evaluateRegressions({ ...good, a11y: 0.98 }, good, noise).length, 1);
  assert.deepEqual(evaluateRegressions({ ...good, perf: 1, lcp: 900 }, good, noise), []);
});

test("warn mode passes budget misses but fails a regression", () => {
  const warn = ratchet("warn", poor);
  const missOnly = evaluateGate({ no3d: { "/": poor } }, warn);
  assert.equal(missOnly.exitCode, 0);
  assert.ok(missOnly.findings.every((finding) => finding.kind === "budget"));
  const regressed = evaluateGate({ no3d: { "/": { ...poor, perf: 0.3 } } }, warn);
  assert.equal(regressed.exitCode, 1);
  assert.ok(regressed.findings.some((finding) => finding.kind === "regression"));
});

test("enforce mode fails on a budget miss and a route without a baseline only checks budgets", () => {
  const enforce = ratchet("enforce", good);
  assert.equal(evaluateGate({ no3d: { "/": good } }, enforce).exitCode, 0);
  assert.equal(evaluateGate({ no3d: { "/": { ...good, lcp: 2100 } } }, enforce).exitCode, 1);
  const unseen = evaluateGate({ no3d: { "/new": good } }, enforce);
  assert.equal(unseen.exitCode, 0);
  assert.deepEqual(unseen.findings, []);
});

test("metricsFromLhr reads category scores and audit values", () => {
  const metrics = metricsFromLhr({
    categories: {
      performance: { score: 0.8 },
      accessibility: { score: 1 },
      "best-practices": { score: 0.96 },
      seo: { score: 0 },
    },
    audits: {
      "largest-contentful-paint": { numericValue: 1234 },
      "cumulative-layout-shift": { numericValue: 0.01 },
      "total-blocking-time": { numericValue: 55 },
    },
  });
  assert.deepEqual(metrics, {
    perf: 0.8,
    a11y: 1,
    bp: 0.96,
    seo: 0,
    lcp: 1234,
    cls: 0.01,
    tbt: 55,
  });
});

test("metricsFromLhr rejects an incomplete run instead of scoring it zero", () => {
  assert.throws(
    () =>
      metricsFromLhr({
        categories: { performance: { score: 0.8 }, accessibility: { score: null } },
        audits: {},
      }),
    /no score for accessibility/,
  );
});

test("parseArgs applies defaults and rejects bad input", () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.runs, 5);
  assert.equal(defaults.routes.length, 8);
  assert.deepEqual(defaults.lanes, ["default", "no3d"]);
  const custom = parseArgs(["--routes", "/,/cv", "--lanes", "no3d", "--runs", "3"]);
  assert.deepEqual(custom.routes, ["/", "/cv"]);
  assert.equal(custom.runs, 3);
  assert.throws(() => parseArgs(["--lanes", "gpu"]));
  assert.throws(() => parseArgs(["--runs", "0"]));
  assert.throws(() => parseArgs(["--routes", "cv"]));
  assert.throws(() => parseArgs(["--bogus"]));
});

test("lane run counts and loopback origin validation", () => {
  const options = parseArgs([
    "--runs",
    "5",
    "--runs-default",
    "3",
    "--origin",
    "http://127.0.0.1:3000/x",
  ]);
  assert.equal(runsForLane(options, "no3d"), 5);
  assert.equal(runsForLane(options, "default"), 3);
  assert.equal(options.origin, "http://127.0.0.1:3000");
  assert.equal(runsForLane(parseArgs(["--runs", "4"]), "default"), 4);
  for (const bad of [
    "https://127.0.0.1:3000",
    "http://example.com:80",
    "http://127.0.0.1",
    "http://localhost:3000",
  ])
    assert.throws(() => loopbackOrigin(bad), /loopback/);
});
