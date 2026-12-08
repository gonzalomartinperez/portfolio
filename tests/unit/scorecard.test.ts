import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";
import {
  addDays,
  buildAxes,
  coverageMeasurement,
  freshOssf,
  loadMeasurements,
  type Measurements,
  main,
  mutationScore,
  ratio,
  regressionFindings,
  warnAgeFindings,
} from "../../tools/scorecard.ts";

test("addDays rolls months and rejects invalid dates", () => {
  assert.equal(addDays("2026-11-14", 14), "2026-11-28");
  assert.equal(addDays("2026-12-25", 14), "2027-01-08");
  assert.throws(() => addDays("nope", 1));
});

test("warn-mode age rule uses a fixed clock and the enforceAfterDays default", () => {
  const ratchets = {
    lighthouse: { mode: "warn", warnSince: "2026-11-14" },
    widget: {
      mode: "warn",
      warnSince: "2026-11-14",
      enforceAfterDays: 30,
      reason: "No panel chunk to measure yet.",
      adr: "ADR 0017",
    },
    coverage: { mode: "enforce", warnSince: "2020-01-01" },
    fluidity: { mode: "warn" },
  };
  const onDeadline = warnAgeFindings(ratchets, "2026-11-28");
  assert.deepEqual(
    onDeadline.map((f) => f.source),
    ["fluidity"],
  );
  assert.match(onDeadline[0]?.message ?? "", /warnSince/);
  const after = warnAgeFindings(ratchets, "2026-11-29");
  assert.deepEqual(
    after.map((f) => f.source),
    ["lighthouse", "fluidity"],
  );
  assert.match(after[0]?.message ?? "", /deadline 2026-11-28/);
  assert.equal(warnAgeFindings(ratchets, "2026-12-14").length, 2);
  assert.equal(warnAgeFindings(ratchets, "2026-12-15").length, 3);
});

test("mutationScore counts timeouts as killed and ignores compile errors", () => {
  const report = {
    files: {
      "a.ts": {
        mutants: [
          { status: "Killed" },
          { status: "Timeout" },
          { status: "Survived" },
          { status: "CompileError" },
        ],
      },
      "b.ts": { mutants: [{ status: "NoCoverage" }, { status: "Killed" }] },
    },
  };
  assert.deepEqual(mutationScore(report), { score: 60, killed: 3, survived: 1, noCoverage: 1 });
  assert.equal(mutationScore({ files: {} }), undefined);
  assert.equal(mutationScore(null), undefined);
});

test("coverageMeasurement needs all four metrics", () => {
  const total = (pct: number) => ({ pct });
  assert.deepEqual(
    coverageMeasurement({
      total: { lines: total(1), branches: total(2), functions: total(3), statements: total(4) },
    }),
    { lines: 1, branches: 2, functions: 3, statements: 4 },
  );
  assert.equal(coverageMeasurement({ total: { lines: total(1) } }), undefined);
});

test("ratio handles floors, ceilings and booleans", () => {
  assert.equal(ratio("min", 45, 90), 0.5);
  assert.equal(ratio("min", 120, 90), 1);
  assert.equal(ratio("max", 4000, 2000), 0.5);
  assert.equal(ratio("max", 1000, 2000), 1);
  assert.equal(ratio("max", 0, 0), 1);
  assert.equal(ratio("max", 3, 0), 0);
  assert.equal(ratio("bool", true), 1);
  assert.equal(ratio("bool", false), 0);
});

const ratchets = {
  coverage: { floors: { lines: 36, branches: 45, functions: 32, statements: 36 } },
  mutation: { break: { nightly: 60 } },
  lighthouse: {
    noise: { perfDrop: 0.05, lcpRatio: 0.15, tbtRatio: 0.25, clsRise: 0.02 },
    baseline: { no3d: { "/": { perf: 0.5, lcp: 4000, tbt: 1000, cls: 0 } } },
  },
  fluidity: {
    tolerance: { frameRatio: 1.25, frameSlackMs: 2, loafExtra: 1, inpRatio: 1.25, inpSlackMs: 16 },
    baseline: {
      measured: { "full/hero": { frameP95Ms: 20, frameP99Ms: 30, loafOver100: 0, inpMaxMs: 100 } },
    },
  },
  a11y: { moderate: { "/work::heading-order": 1 }, tabStopsToPrimaryCta: { "en:/": 12 } },
};

test("regressions fail beyond tolerance and pass inside it", () => {
  const ok: Measurements = {
    coverage: { lines: 36, branches: 45.1, functions: 40, statements: 36 },
    mutation: { score: 60, killed: 1, survived: 0, noCoverage: 0 },
    lighthouse: { no3d: { "/": { perf: 0.46, lcp: 4600, tbt: 1250, cls: 0.02 } } },
    fluidity: { "full/hero": { frameP95Ms: 25, frameP99Ms: 37.5, loafOver100: 1, inpMaxMs: 141 } },
    a11y: { critical: 0, serious: 0, moderate: 1, minor: 0, tabStops: { "en:/": 12 } },
    flake: { requiredFlaky: 0, failing: 0 },
  };
  assert.deepEqual(regressionFindings(ratchets, ok), []);
  const bad: Measurements = {
    coverage: { lines: 35.9, branches: 45, functions: 32, statements: 36 },
    mutation: { score: 59.9, killed: 1, survived: 1, noCoverage: 0 },
    lighthouse: { no3d: { "/": { perf: 0.44, lcp: 4601, tbt: 1251, cls: 0.03 } } },
    fluidity: { "full/hero": { frameP95Ms: 25.1, frameP99Ms: 38, loafOver100: 2, inpMaxMs: 142 } },
    a11y: { critical: 0, serious: 1, moderate: 2, minor: 0, tabStops: { "en:/": 13 } },
    flake: { requiredFlaky: 1, failing: 0 },
  };
  const messages = regressionFindings(ratchets, bad).map((f) => `${f.source}: ${f.message}`);
  for (const expected of [
    "coverage: lines 35.9% is below the ratchet floor 36%",
    "mutation: score 59.9",
    "lighthouse: no3d /: perf 0.44",
    "lighthouse: no3d /: lcp 4601",
    "lighthouse: no3d /: tbt 1251",
    "lighthouse: no3d /: cls 0.03",
    "fluidity: full/hero: frame p95 25.1",
    "fluidity: full/hero: frame p99 38",
    "fluidity: full/hero: 2 LoAF",
    "fluidity: full/hero: INP 142",
    "a11y: 0 critical and 1 serious",
    "a11y: moderate findings 2",
    "a11y: en:/: 13 tab stops",
    "flake: 1 required",
  ])
    assert.ok(
      messages.some((m) => m.startsWith(expected)),
      `missing: ${expected}`,
    );
  assert.equal(messages.length, 14);
});

test("a metric without a baseline or ratchet is not a regression", () => {
  const m: Measurements = {
    lighthouse: { default: { "/work": { perf: 0.1, lcp: 99999, tbt: 99999, cls: 1 } } },
    fluidity: { "reduced/new": { frameP95Ms: 99 } },
  };
  assert.deepEqual(regressionFindings(ratchets, m), []);
  assert.deepEqual(
    regressionFindings({}, { coverage: { lines: 0, branches: 0, functions: 0, statements: 0 } }),
    [],
  );
});

test("axes fill inputs from measurements and leave judgement axes evaluator-only", () => {
  const skeleton = {
    rubrics: "v2",
    axes: {
      D3: { name: "Tests", baseline: 74, target: 95 },
      D6: { name: "Performance", baseline: 42, target: 95 },
      P3: { name: "Accessibility", baseline: 88, target: 95 },
      D1: { name: "Architecture", baseline: 82, target: 95 },
    },
  };
  const m: Measurements = {
    coverage: { lines: 90, branches: 42.5, functions: 1, statements: 1 },
    mutation: { score: 75, killed: 1, survived: 0, noCoverage: 0 },
    flake: { requiredFlaky: 0, failing: 0 },
    a11y: { critical: 0, serious: 0, moderate: 0, minor: 0, tabStops: {} },
  };
  const axes = buildAxes(skeleton, {}, m, () => true);
  assert.equal(axes.D3?.measured, 91.67);
  assert.equal(axes.D3?.coverage, 1);
  assert.equal(axes.D3?.inputs.branchCoverage?.ratio, 0.5);
  assert.equal(axes.D6?.measured, null);
  assert.equal(axes.D6?.partialScore, null);
  assert.equal(axes.P3?.measured, null);
  assert.equal(axes.P3?.partialScore, 100);
  assert.equal(axes.P3?.evaluatorOnly, true);
  assert.equal(axes.D1?.evaluatorOnly, true);
  assert.deepEqual(axes.D1?.inputs, {});
  const noProperties = buildAxes(skeleton, {}, m, () => false);
  assert.equal(noProperties.D3?.measured, 69.44);
});

test("D6 is complete only when every criterion has an input", () => {
  const skeleton = { axes: { D6: { name: "Performance", baseline: 42, target: 95 } } };
  const m: Measurements = {
    lighthouse: { no3d: { "/": { perf: 0.45, lcp: 4000, tbt: 400, cls: 0.1 } } },
    fluidity: { "full/hero": { frameP95Ms: 40, loafOver100: 1, inpMaxMs: 300 } },
    bundle: { homeJsGzKiB: 220 },
  };
  const d6 = buildAxes(skeleton, {}, m, () => true).D6;
  assert.equal(d6?.coverage, 1);
  // 0.35*.5 + .25*.5 + .15*.5 + .05*.5 + .05*.5 + .05*.5 + .05*0 + .05*.5
  assert.equal(d6?.measured, 47.5);
});

test("loadMeasurements reads present artifacts and lists the missing ones", () => {
  const files: Record<string, unknown> = {
    "/a/coverage/coverage-summary.json": {
      total: {
        lines: { pct: 1 },
        branches: { pct: 2 },
        functions: { pct: 3 },
        statements: { pct: 4 },
      },
    },
    "/a/nightly-fluidity/full.json": {
      lane: "full",
      scenarios: { hero: { frameP95Ms: 12, junk: "x" } },
    },
    "/a/nightly-flake/report.json": { requiredFlaky: 0 },
  };
  const { measurements, missing } = loadMeasurements(
    "/a",
    (file) => files[file],
    () => ["full.json"],
  );
  assert.equal(measurements.coverage?.branches, 2);
  assert.deepEqual(measurements.fluidity, { "full/hero": { frameP95Ms: 12 } });
  assert.equal(measurements.flake?.requiredFlaky, 0);
  assert.deepEqual(missing, [
    "nightly-mutation/mutation.json",
    "nightly-lighthouse/summary.json",
    "nightly-a11y/summary.json",
    "nightly-bundle/summary.json",
  ]);
});

function workspace() {
  const root = mkdtempSync(path.join(os.tmpdir(), "scorecard-"));
  const ratchetDir = path.join(root, "ratchets");
  mkdirSync(ratchetDir);
  writeFileSync(
    path.join(ratchetDir, "scorecard.json"),
    JSON.stringify({ rubrics: "v2", axes: { D3: { name: "Tests", baseline: 74, target: 95 } } }),
  );
  writeFileSync(
    path.join(ratchetDir, "gate.json"),
    JSON.stringify({ mode: "warn", warnSince: "2026-11-14" }),
  );
  return { root, ratchetDir };
}

test("main writes scorecard.json, appends the step summary and fails on an aged warn gate", () => {
  const { root, ratchetDir } = workspace();
  const out = path.join(root, "out", "scorecard.json");
  const summary = path.join(root, "summary.md");
  const lines: string[] = [];
  const base = ["--ratchets", ratchetDir, "--out", out];
  const code = main([...base, "--today", "2026-11-20"], { GITHUB_STEP_SUMMARY: summary }, (l) =>
    lines.push(l),
  );
  assert.equal(code, 0);
  const card = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(card.verdict, "incomplete");
  assert.equal(card.axes.D3.evaluatorOnly, false);
  assert.ok(card.findings.some((f: { message: string }) => f.message.includes("--artifacts")));
  assert.match(readFileSync(summary, "utf8"), /### Scorecard/);
  assert.match(lines.join("\n"), /D3/);
  const late = main([...base, "--today", "2026-11-29"], {}, () => {});
  assert.equal(late, 1);
  assert.equal(JSON.parse(readFileSync(out, "utf8")).verdict, "fail");
});

test("--ratchets-only checks only the warn age and writes nothing", () => {
  const { root, ratchetDir } = workspace();
  const out = path.join(root, "never.json");
  const lines: string[] = [];
  assert.equal(
    main(
      ["--ratchets", ratchetDir, "--ratchets-only", "--out", out, "--today", "2026-11-20"],
      {},
      (l) => lines.push(l),
    ),
    0,
  );
  assert.match(lines.join(""), /no gate in warn mode/);
  assert.throws(() => readFileSync(out));
  assert.equal(
    main(["--ratchets", ratchetDir, "--ratchets-only", "--today", "2027-01-01"], {}, () => {}),
    1,
  );
});

test("warn-age validation reports malformed dates and day counts as findings", () => {
  const bad = {
    a: { mode: "warn", warnSince: "11/14/2026" },
    b: { mode: "warn", warnSince: "2026-11-14", enforceAfterDays: -1 },
    c: { mode: "warn", warnSince: "2026-11-14", enforceAfterDays: 1.5 },
    d: { mode: "warn", warnSince: "2026-11-14", enforceAfterDays: "7" },
    e: { mode: "warn", warnSince: "2026-11-14", enforceAfterDays: 0 },
  };
  const found = warnAgeFindings(bad, "2026-11-14");
  assert.deepEqual(
    found.map((f) => f.source),
    ["a", "b", "c", "d"],
  );
  assert.deepEqual(
    warnAgeFindings(bad, "2026-11-15").map((f) => f.source),
    ["a", "b", "c", "d", "e"],
  );
  assert.equal(warnAgeFindings(bad, "today")[0]?.source, "clock");
});

test("flake failing tests are regressions and --require turns missing inputs into failures", () => {
  const found = regressionFindings({}, { flake: { requiredFlaky: 0, failing: 2 } });
  assert.match(found[0]?.message ?? "", /2 required test/);
  const { ratchetDir, root } = workspace();
  const args = [
    "--ratchets",
    ratchetDir,
    "--out",
    path.join(root, "o.json"),
    "--today",
    "2026-11-15",
  ];
  const artifacts = path.join(root, "art");
  mkdirSync(artifacts);
  assert.equal(
    main([...args, "--artifacts", artifacts], {}, () => {}),
    0,
  );
  assert.equal(
    main([...args, "--artifacts", artifacts, "--require", "coverage,flake"], {}, () => {}),
    1,
  );
  const card = JSON.parse(readFileSync(path.join(root, "o.json"), "utf8"));
  const levels = Object.fromEntries(
    card.findings.map((f: { message: string; level: string }) => [f.message, f.level]),
  );
  assert.equal(levels["missing coverage/coverage-summary.json"], "fail");
  assert.equal(levels["missing nightly-mutation/mutation.json"], "warn");
  assert.equal(
    main([...args, "--artifacts", artifacts, "--require", "nope"], {}, () => {}),
    1,
  );
});

test("a dispatch with a different event SHA records the measured candidate and both SHAs", () => {
  const { root, ratchetDir } = workspace();
  const out = path.join(root, "sha.json");
  const run = (env: Record<string, string>) => {
    main(["--ratchets", ratchetDir, "--out", out, "--today", "2026-11-20"], env, () => {});
    return JSON.parse(readFileSync(out, "utf8"));
  };
  const event = "a".repeat(40);
  const candidate = "b".repeat(40);
  const ref = "c".repeat(40);
  const card = run({ GITHUB_SHA: event, CANDIDATE_SHA: candidate, CANDIDATE_REF_SHA: ref });
  assert.equal(card.sha, candidate);
  assert.equal(card.eventSha, event);
  assert.equal(card.candidateRefSha, ref);
  assert.equal(card.shaDiffers, true);
  assert.equal(run({ GITHUB_SHA: event, CI_SOURCE_SHA: candidate }).sha, candidate);
  const same = run({ GITHUB_SHA: event });
  assert.equal(same.sha, event);
  assert.equal(same.shaDiffers, false);
  assert.equal(run({}).sha, null);
});

test("missing inputs make the verdict incomplete, never pass", () => {
  const { root, ratchetDir } = workspace();
  const out = path.join(root, "inc.json");
  const artifacts = path.join(root, "empty");
  mkdirSync(artifacts);
  const args = ["--ratchets", ratchetDir, "--out", out, "--today", "2026-11-20"];
  assert.equal(
    main([...args, "--artifacts", artifacts], {}, () => {}),
    0,
  );
  assert.equal(JSON.parse(readFileSync(out, "utf8")).verdict, "incomplete");
  main([...args, "--artifacts", artifacts, "--require", "coverage"], {}, () => {});
  assert.equal(JSON.parse(readFileSync(out, "utf8")).verdict, "fail");
});

test("a stale or undated OpenSSF result is not fresh for D5", () => {
  const ossf = (extra: Record<string, unknown>) => ({
    "ossf-scorecard": { score: 6.4, ...extra },
  });
  const fresh = freshOssf(ossf({ date: "2026-11-21" }), "2026-12-05");
  assert.equal(fresh.findings.length, 0);
  assert.equal(fresh.ratchets["ossf-scorecard"]?.score, 6.4);
  for (const date of ["2026-11-20", undefined, "garbage", "2026-12-06"]) {
    const stale = freshOssf(ossf({ date }), "2026-12-05");
    assert.equal(stale.ratchets["ossf-scorecard"]?.score, undefined);
    assert.match(stale.findings[0]?.message ?? "", /not counted for D5/);
  }
  assert.deepEqual(freshOssf({}, "2026-12-05").findings, []);

  const { root, ratchetDir } = workspace();
  writeFileSync(
    path.join(ratchetDir, "scorecard.json"),
    JSON.stringify({ axes: { D5: { name: "Supply chain", baseline: 60, target: 95 } } }),
  );
  writeFileSync(path.join(ratchetDir, "gate.json"), JSON.stringify({ mode: "enforce" }));
  writeFileSync(
    path.join(ratchetDir, "ossf-scorecard.json"),
    JSON.stringify({ score: 6.4, date: "2026-11-14" }),
  );
  const out = path.join(root, "d5.json");
  main(["--ratchets", ratchetDir, "--out", out, "--today", "2026-12-05"], {}, () => {});
  const card = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(card.axes.D5.measured, null);
  assert.equal(card.axes.D5.inputs.ossfScorecard.value, null);
  assert.equal(card.verdict, "incomplete");
});

const adrFields = { reason: "No CI measurement exists yet.", adr: "ADR 0017" };

test("a warn window longer than the default needs a recorded reason and ADR", () => {
  const bare = { widget: { mode: "warn", warnSince: "2026-12-05", enforceAfterDays: 57 } };
  const rejected = warnAgeFindings(bare, "2026-12-08");
  assert.equal(rejected.length, 1);
  assert.match(rejected[0]?.message ?? "", /needs a non-empty reason and an adr/);
  for (const bad of [
    { reason: "  ", adr: "ADR 0017" },
    { reason: "x", adr: "0017" },
    { reason: "x" },
    { adr: "ADR 0017" },
  ])
    assert.equal(warnAgeFindings({ widget: { ...bare.widget, ...bad } }, "2026-12-08").length, 1);
  const documented = { widget: { ...bare.widget, ...adrFields } };
  assert.deepEqual(warnAgeFindings(documented, "2027-01-31"), []);
  assert.equal(warnAgeFindings(documented, "2027-02-01").length, 1);
});

test("targetsMode advisory is valid only with mode enforce, a reason and an ADR", () => {
  const ok = { bundle: { mode: "enforce", targetsMode: "advisory", ...adrFields } };
  assert.deepEqual(warnAgeFindings(ok, "2030-01-01"), []);
  const cases = [
    { mode: "warn", warnSince: "2026-12-05", targetsMode: "advisory", ...adrFields },
    { mode: "enforce", targetsMode: "off", ...adrFields },
    { mode: "enforce", targetsMode: "advisory" },
  ];
  for (const bundle of cases)
    assert.equal(warnAgeFindings({ bundle }, "2026-12-08").length, 1, JSON.stringify(bundle));
});

test("the repository ratchets pass today, after 2026-12-19 and until 2027-01-31, then fail", () => {
  const run = (today: string) => {
    const lines: string[] = [];
    const code = main(["--ratchets", "ratchets", "--ratchets-only", "--today", today], {}, (l) =>
      lines.push(l),
    );
    return { code, text: lines.join("") };
  };
  for (const today of ["2026-12-08", "2026-12-19", "2026-12-20", "2027-01-30", "2027-01-31"])
    assert.equal(run(today).code, 0, today);
  const late = run("2027-02-01");
  assert.equal(late.code, 1);
  for (const gate of ["fluidity", "lighthouse", "widget"])
    assert.match(late.text, new RegExp(gate));
  assert.doesNotMatch(late.text, /bundle/);
});
