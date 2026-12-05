import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";
import { buildReport, collectRuns, main, markdownSummary } from "../../tools/flake-report.ts";
import {
  addDays,
  loadQuarantine,
  parseQuarantine,
  quarantineCap,
  quarantinePattern,
  quarantineProblems,
} from "../../tools/quarantine.ts";

const run = (status: string) => ({ status });
const testCase = (project: string, ...statuses: string[]) => ({
  projectName: project,
  results: statuses.map(run),
});
// Repeat-each produces one test entry per repetition, each with a single result (retries 0).
const report = {
  suites: [
    {
      title: "routes.spec.ts",
      file: "routes.spec.ts",
      specs: [
        {
          title: "stable",
          file: "routes.spec.ts",
          tests: [testCase("desktop", "passed"), testCase("desktop", "passed")],
        },
        {
          title: "flaky",
          file: "routes.spec.ts",
          tests: [testCase("desktop", "passed"), testCase("desktop", "failed")],
        },
        {
          title: "broken",
          file: "routes.spec.ts",
          tests: [testCase("desktop", "timedOut"), testCase("desktop", "failed")],
        },
      ],
      suites: [
        {
          title: "nested",
          specs: [
            {
              title: "per project",
              file: "routes.spec.ts",
              tests: [
                testCase("desktop", "passed"),
                testCase("iphone-webkit", "passed"),
                testCase("iphone-webkit", "interrupted"),
                testCase("iphone-webkit", "skipped"),
              ],
            },
          ],
        },
      ],
    },
  ],
};

test("collectRuns counts repetitions per test and project and ignores skipped ones", () => {
  const runs = collectRuns(report);
  const by = Object.fromEntries(runs.map((r) => [`${r.project}:${r.title}`, [r.passed, r.failed]]));
  assert.deepEqual(by, {
    "desktop:stable": [2, 0],
    "desktop:flaky": [1, 1],
    "desktop:broken": [0, 2],
    "desktop:per project": [1, 0],
    "iphone-webkit:per project": [1, 1],
  });
  assert.deepEqual(collectRuns(null), []);
  assert.deepEqual(collectRuns({ suites: [{ specs: [{ title: 1 }, null] }] }), []);
});

test("buildReport separates flaky from consistently failing tests", () => {
  const built = buildReport(collectRuns(report), "2026-11-14T00:00:00Z");
  assert.deepEqual(built.flaky.map((r) => r.title).sort(), ["flaky", "per project"]);
  assert.deepEqual(
    built.failing.map((r) => r.title),
    ["broken"],
  );
  assert.equal(built.requiredFlaky, 2);
  assert.equal(built.total, 5);
  assert.match(markdownSummary(built), /2 flaky, 1 consistently failing, 0 unexpected pass/);
  assert.match(markdownSummary(built), /\| flaky \| desktop \| 1 \| 1 \|/);
  assert.equal(markdownSummary(buildReport([], "x")).includes("| Flaky test"), false);
});

const withExpected = (expectedStatus: string, ...statuses: string[]) => ({
  ...testCase("p", ...statuses),
  expectedStatus,
});
const single = (title: string, ...tests: object[]) => ({
  suites: [{ title: "x.spec.ts", specs: [{ title, tests }] }],
});

test("an expected failure is not a failure and an unexpected pass is a defect", () => {
  const expectedFailure = collectRuns(single("known", withExpected("failed", "failed")));
  assert.deepEqual([expectedFailure[0]?.passed, expectedFailure[0]?.failed], [1, 0]);
  const built = buildReport(expectedFailure, "x");
  assert.deepEqual(
    [built.requiredFlaky, built.failing.length, built.unexpectedPasses.length],
    [0, 0, 0],
  );

  const unexpected = buildReport(
    collectRuns(single("stale", withExpected("failed", "passed"))),
    "x",
  );
  assert.equal(unexpected.unexpectedPasses.length, 1);
  assert.equal(unexpected.failing.length, 0);
  assert.equal(unexpected.requiredFlaky, 0);
  assert.match(markdownSummary(unexpected), /1 unexpected pass/);
});

test("a retry-pass is a flake and a skipped test is neutral", () => {
  const retried = buildReport(collectRuns(single("retry", testCase("p", "failed", "passed"))), "x");
  assert.equal(retried.requiredFlaky, 1);
  assert.equal(retried.flaky[0]?.retried, 1);
  assert.equal(retried.failing.length, 0);
  const skipped = collectRuns(single("skip", withExpected("skipped", "skipped")));
  assert.deepEqual([skipped[0]?.passed, skipped[0]?.failed, skipped[0]?.unexpectedPass], [0, 0, 0]);
  const timedOut = buildReport(
    collectRuns(single("slow", withExpected("failed", "timedOut"))),
    "x",
  );
  assert.equal(timedOut.failing.length, 0);
});

test("--strict fails on an unexpected pass", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "flake-"));
  const input = path.join(dir, "pw.json");
  writeFileSync(input, JSON.stringify(single("stale", withExpected("failed", "passed"))));
  const out = path.join(dir, "report.json");
  assert.equal(
    main(["report", input, "--out", out], {}, () => {}),
    0,
  );
  assert.equal(
    main(["report", input, "--out", out, "--strict"], {}, () => {}),
    1,
  );
});

test("quarantineCap is min(2%, 5) and at least one for a non-empty suite", () => {
  assert.equal(quarantineCap(0), 0);
  assert.equal(quarantineCap(10), 1);
  assert.equal(quarantineCap(100), 2);
  assert.equal(quarantineCap(101), 3);
  assert.equal(quarantineCap(1000), 5);
});

const entry = (test: string, since = "2026-11-10") => ({ test, reason: "timing", since });

test("quarantine policy fails over the cap and past the deadline", () => {
  assert.deepEqual(quarantineProblems([], 100, "2030-01-01"), []);
  assert.deepEqual(quarantineProblems([entry("a")], 100, "2026-11-17"), []);
  assert.match(
    quarantineProblems([entry("a"), entry("b"), entry("c")], 100, "2026-11-11")[0] ?? "",
    /over the cap of 2/,
  );
  assert.deepEqual(quarantineProblems([entry("a")], 100, "2026-11-17"), []);
  assert.match(
    quarantineProblems([entry("a")], 100, "2026-11-18")[0] ?? "",
    /past its deadline 2026-11-17/,
  );
  const early = { ...entry("a"), deadline: "2026-11-12" };
  assert.deepEqual(quarantineProblems([early], 100, "2026-11-12"), []);
  assert.match(
    quarantineProblems([early], 100, "2026-11-13")[0] ?? "",
    /past its deadline 2026-11-12/,
  );
});

test("quarantine entries are validated", () => {
  const problems = quarantineProblems(
    [
      { test: "", reason: "x", since: "2026-11-10" },
      { test: "a", reason: " ", since: "2026-11-10" },
      { test: "b", reason: "x", since: "yesterday" },
      { test: "c", reason: "x", since: "2026-11-10", deadline: "2026-11-30" },
      entry("d"),
      entry("d"),
    ],
    1000,
    "2026-11-10",
  ).join("\n");
  assert.match(problems, /test title is required/);
  assert.match(problems, /"a": reason is required/);
  assert.match(problems, /"b": since must be YYYY-MM-DD/);
  assert.match(
    problems,
    /"c": deadline must be a date no later than since \+ 7 days \(2026-11-17\)/,
  );
  assert.match(problems, /"d": listed twice/);
});

test("quarantinePattern escapes titles and is undefined when empty", () => {
  assert.equal(quarantinePattern([]), undefined);
  const pattern = quarantinePattern([entry("a (b) [c]."), entry("x/y")]);
  assert.ok(pattern?.test("desktop › routes.spec.ts › a (b) [c]."));
  assert.ok(pattern?.test("x/y"));
  assert.equal(pattern?.test("a b c"), false);
  assert.ok(pattern?.test("routes.spec.ts a (b) [c]. @journey @slow"));
  const short = quarantinePattern([entry("login")]);
  assert.ok(short?.test("desktop routes.spec.ts auth login"));
  assert.ok(short?.test("login @journey"));
  assert.equal(short?.test("auth login redirects"), false);
  assert.equal(short?.test("auth relogin"), false);
  assert.equal(short?.test("login is shown after logout"), false);
  assert.deepEqual(parseQuarantine({ entries: [entry("a")] }), [entry("a")]);
  assert.deepEqual(parseQuarantine("nope"), []);
  assert.equal(addDays("2026-11-28", 7), "2026-12-05");
});

test("the committed quarantine starts empty and passes its own check", () => {
  assert.deepEqual(loadQuarantine("tests/quarantine.json"), []);
  assert.equal(
    main(["check"], {}, () => {}),
    0,
  );
});

test("main report writes the artifact and the step summary", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "flake-"));
  const input = path.join(dir, "pw.json");
  writeFileSync(input, JSON.stringify(report));
  const out = path.join(dir, "flake", "report.json");
  const summary = path.join(dir, "summary.md");
  const lines: string[] = [];
  assert.equal(
    main(["report", input, "--out", out], { GITHUB_STEP_SUMMARY: summary }, (l) => lines.push(l)),
    0,
  );
  assert.equal(JSON.parse(readFileSync(out, "utf8")).requiredFlaky, 2);
  assert.match(readFileSync(summary, "utf8"), /### Flake detector/);
  assert.equal(
    main(["report", input, "--out", out, "--strict"], {}, () => {}),
    1,
  );
  writeFileSync(input, JSON.stringify({ suites: [] }));
  assert.equal(
    main(["report", input, "--out", out], {}, () => {}),
    1,
  );
  assert.equal(
    main(["nonsense"], {}, () => {}),
    1,
  );
});

test("main check fails on a quarantine past its deadline", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "quarantine-"));
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "quarantine.json");
  writeFileSync(file, JSON.stringify({ entries: [entry("a")] }));
  assert.equal(
    main(["check", "--file", file, "--total", "100", "--today", "2026-11-17"], {}, () => {}),
    0,
  );
  assert.equal(
    main(["check", "--file", file, "--total", "100", "--today", "2026-11-18"], {}, () => {}),
    1,
  );
});

test("the same test title in different describe blocks is counted separately", () => {
  const twice = {
    suites: [
      {
        title: "x.spec.ts",
        suites: [
          { title: "one", specs: [{ title: "t", tests: [testCase("p", "passed")] }] },
          { title: "two", specs: [{ title: "t", tests: [testCase("p", "failed")] }] },
        ],
      },
    ],
  };
  assert.equal(collectRuns(twice).length, 2);
  assert.equal(buildReport(collectRuns(twice), "x").requiredFlaky, 0);
});
