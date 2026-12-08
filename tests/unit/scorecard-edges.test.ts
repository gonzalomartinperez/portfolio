import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";
import {
  buildAxes,
  coverageMeasurement,
  loadMeasurements,
  type Measurements,
  mutationScore,
  readRatchets,
  regressionFindings,
  summaryTable,
} from "../../tools/scorecard.ts";

const reader = (files: Record<string, unknown>) => (file: string) => files[file];

test("coverage needs all four finite percentages", () => {
  const pct = (value: unknown) => ({ pct: value });
  const full = { lines: pct(1), branches: pct(2), functions: pct(3), statements: pct(4) };
  assert.deepEqual(coverageMeasurement({ total: full }), {
    lines: 1,
    branches: 2,
    functions: 3,
    statements: 4,
  });
  for (const key of Object.keys(full)) {
    assert.equal(coverageMeasurement({ total: { ...full, [key]: pct("Unknown") } }), undefined);
    assert.equal(coverageMeasurement({ total: { ...full, [key]: pct(Number.NaN) } }), undefined);
    assert.equal(coverageMeasurement({ total: { ...full, [key]: 5 } }), undefined);
  }
  assert.equal(coverageMeasurement(null), undefined);
  assert.equal(coverageMeasurement({ total: [] }), undefined);
});

test("mutation score ignores malformed files and mutants, and is undefined without counted mutants", () => {
  assert.equal(mutationScore(null), undefined);
  assert.equal(mutationScore({ files: [] }), undefined);
  assert.equal(
    mutationScore({
      files: { a: { mutants: "no" }, b: null, c: { mutants: [{ status: 1 }, null] } },
    }),
    undefined,
  );
  assert.deepEqual(
    mutationScore({
      files: {
        a: { mutants: [{ status: "Killed" }, { status: "NoCoverage" }, { status: "Ignored" }] },
      },
    }),
    { score: 50, killed: 1, survived: 0, noCoverage: 1 },
  );
});

test("loadMeasurements skips malformed fluidity and a11y artifacts and reports them missing", () => {
  const dir = "d";
  const files = {
    "d/nightly-fluidity/a.json": {
      lane: "full",
      scenarios: { hero: { frameP95Ms: 20, note: "x" }, bad: 1 },
    },
    "d/nightly-fluidity/b.json": { lane: 5, scenarios: {} },
    "d/nightly-fluidity/c.json": { lane: "x" },
    "d/nightly-a11y/summary.json": {
      violations: { critical: "3", serious: 1 },
      tabStopsToPrimaryCta: { "en:/": 12, "es:/": "n" },
    },
    "d/nightly-flake/report.json": { requiredFlaky: 2, failing: "none" },
    "d/nightly-bundle/summary.json": { homeJsGzKiB: "big" },
    "d/nightly-lighthouse/summary.json": { results: [] },
  } as Record<string, unknown>;
  const { measurements, missing } = loadMeasurements(dir, reader(files), (directory) =>
    directory.endsWith("nightly-fluidity") ? ["a.json", "b.json", "c.json"] : [],
  );
  assert.deepEqual(measurements.fluidity, { "full/hero": { frameP95Ms: 20 } });
  assert.deepEqual(measurements.a11y, {
    critical: 0,
    serious: 1,
    moderate: 0,
    minor: 0,
    tabStops: { "en:/": 12 },
  });
  assert.deepEqual(measurements.flake, { requiredFlaky: 2, failing: 0 });
  assert.equal(measurements.bundle, undefined);
  assert.ok(missing.includes("nightly-bundle/summary.json"));
  assert.ok(missing.includes("coverage/coverage-summary.json"));
  assert.ok(missing.includes("nightly-lighthouse/summary.json"));
});

test("loadMeasurements lists the fluidity glob when no scenario file is usable", () => {
  const { missing, measurements } = loadMeasurements("d", reader({}), () => []);
  assert.ok(missing.includes("nightly-fluidity/*.json"));
  assert.equal(measurements.fluidity, undefined);
});

test("regression checks tolerate missing noise, partial baselines and non-object ratchets", () => {
  const ratchets = {
    coverage: { floors: { lines: 50, branches: "n/a" } },
    mutation: { break: "high" },
    lighthouse: {
      baseline: {
        no3d: { "/": { perf: 0.9, lcp: 1000 }, "/gone": { perf: 1 }, "/x": "bad" },
        other: 1,
      },
    },
    fluidity: {
      tolerance: {},
      baseline: { measured: { "full/a": "bad", "full/b": { frameP95Ms: 10 } } },
    },
    a11y: { moderate: { x: 1, y: "z" }, tabStopsToPrimaryCta: { "en:/": 5 } },
  } as never;
  const m: Measurements = {
    coverage: { lines: 49, branches: 0, functions: 0, statements: 0 },
    mutation: { score: 0, killed: 0, survived: 1, noCoverage: 0 },
    lighthouse: { no3d: { "/": { perf: 0.89, lcp: 1001 } } },
    fluidity: { "full/a": { frameP95Ms: 99 }, "full/b": { frameP95Ms: 10.5 }, "full/new": {} },
    a11y: { critical: 0, serious: 0, moderate: 1, minor: 0, tabStops: { "en:/": 5, "es:/": 99 } },
  };
  const found = regressionFindings(ratchets, m).map((f) => `${f.source}:${f.message}`);
  assert.deepEqual(
    found.filter((line) => !line.startsWith("fluidity")),
    [
      "coverage:lines 49% is below the ratchet floor 50%",
      "lighthouse:no3d /: perf 0.89 dropped from 0.9 (allowed 0)",
      "lighthouse:no3d /: lcp 1001 exceeds 1000",
    ],
  );
  // With empty tolerance a frame must not exceed its baseline at all.
  assert.deepEqual(
    found.filter((line) => line.startsWith("fluidity")),
    ["fluidity:full/b: frame p95 10.5 ms regressed from 10 ms"],
  );
});

test("an INP ratio and slack extend the limit; a missing current INP counts as zero", () => {
  const ratchets = {
    fluidity: {
      tolerance: { inpRatio: 1.5, inpSlackMs: 10, loafExtra: 1 },
      baseline: { measured: { "full/a": { inpMaxMs: 100, loafOver100: 0 } } },
    },
  } as never;
  const at = (inpMaxMs?: number, loafOver100?: number) =>
    regressionFindings(ratchets, {
      fluidity: {
        "full/a": {
          ...(inpMaxMs === undefined ? {} : { inpMaxMs }),
          ...(loafOver100 === undefined ? {} : { loafOver100 }),
        },
      },
    }).length;
  assert.equal(at(160), 0);
  assert.equal(at(161), 1);
  assert.equal(at(undefined, undefined), 0);
  assert.equal(at(undefined, 1), 0);
  assert.equal(at(undefined, 2), 1);
});

test("summaryTable marks partial scores, lists missing artifacts and prints findings", () => {
  const axes = {
    D1: {
      name: "A",
      baseline: 80,
      target: 95,
      measured: 91,
      partialScore: 91,
      coverage: 1,
      evaluatorOnly: false,
      inputs: {},
    },
    D2: {
      name: "B",
      baseline: null,
      target: null,
      measured: null,
      partialScore: 40,
      coverage: 0.5,
      evaluatorOnly: true,
      inputs: {},
    },
    D3: {
      name: "C",
      baseline: null,
      target: null,
      measured: null,
      partialScore: null,
      coverage: 0,
      evaluatorOnly: true,
      inputs: {},
    },
  };
  const table = summaryTable(axes, [{ level: "warn", source: "s", message: "m" }], ["x.json"]);
  assert.match(table, /\| D1 \| A \| 80 \| 91 \| 100% \| automatic \|/);
  assert.match(table, /\| D2 \| B \| - \| 40 \(partial\) \| 50% \| evaluator \|/);
  assert.match(table, /\| D3 \| C \| - \| - \| 0% \| evaluator \|/);
  assert.match(table, /Missing artifacts: x\.json/);
  assert.match(table, /\| warn \| s \| m \|/);
  assert.match(summaryTable({}, [], []), /No ratchet findings\./);
});

test("buildAxes keeps unknown axes evaluator-only with zero coverage and tolerates a bad skeleton", () => {
  const axes = buildAxes({ axes: { ZZ: { name: 7 }, YY: "junk" } }, {}, {}, () => false);
  assert.equal(axes.ZZ?.name, "7");
  assert.equal(axes.ZZ?.evaluatorOnly, true);
  assert.equal(axes.ZZ?.coverage, 0);
  assert.equal(axes.ZZ?.measured, null);
  assert.equal(axes.YY?.name, "YY");
  assert.deepEqual(
    buildAxes({ axes: 3 }, {}, {}, () => true),
    {},
  );
});

test("readRatchets reads JSON objects only and rejects anything else", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ratchets-"));
  writeFileSync(path.join(dir, "b.json"), '{"mode":"warn"}');
  writeFileSync(path.join(dir, "a.json"), "{}");
  writeFileSync(path.join(dir, "notes.txt"), "ignored");
  mkdirSync(path.join(dir, "sub.json.d"));
  assert.deepEqual(Object.keys(readRatchets(dir)), ["a", "b"]);
  writeFileSync(path.join(dir, "c.json"), "[]");
  assert.throws(() => readRatchets(dir), /c\.json is not a JSON object/);
  writeFileSync(path.join(dir, "c.json"), "{broken");
  assert.throws(() => readRatchets(dir), /not a JSON object/);
});
