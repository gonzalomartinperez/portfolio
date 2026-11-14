import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, vi } from "vitest";
import {
  baseFloors,
  changedDiff,
  checkFloors,
  DIFF_ARGS,
  diffCoverage,
  evaluate,
  floorRegressions,
  inScope,
  main,
  parseDiffHunks,
  parseLcov,
  percent,
} from "../../tools/coverage-gate.ts";

const lcov = `SF:src/a.ts
DA:1,1
DA:2,0
DA:3,4
end_of_record
SF:/repo/tools/b.mjs
DA:10,0
end_of_record
`;

test("parseLcov reads line hits and relativizes absolute paths", () => {
  const files = parseLcov(lcov, "/repo");
  assert.deepEqual([...files.keys()], ["src/a.ts", "tools/b.mjs"]);
  assert.equal(files.get("src/a.ts")?.get(3), 4);
});

test("parseDiffHunks expands added ranges and ignores deletions and removed files", () => {
  const diff = [
    "+++ b/src/a.ts",
    "@@ -1,2 +1,3 @@",
    "@@ -9 +12 @@",
    "@@ -20,2 +22,0 @@",
    "+++ /dev/null",
    "@@ -1,5 +0,0 @@",
  ].join("\n");
  assert.deepEqual(parseDiffHunks(diff).get("src/a.ts"), [1, 2, 3, 12]);
  assert.equal(parseDiffHunks(diff).size, 1);
});

test("percent handles empty and rounded totals", () => {
  assert.equal(percent(0, 0), 100);
  assert.equal(percent(1, 3), 33.33);
});

test("inScope covers src, content and tools sources only", () => {
  assert.equal(inScope("src/features/x/domain/y.ts"), true);
  assert.equal(inScope("tools/coverage-gate.ts"), true);
  assert.equal(inScope("tools/api-contract/x.ts"), false);
  assert.equal(inScope("tests/unit/x.test.ts"), false);
  assert.equal(inScope("src/x.test.ts"), false);
  assert.equal(inScope("docs/x.md"), false);
});

test("diffCoverage counts only changed executable in-scope lines", () => {
  const files = parseLcov(lcov, "/repo");
  const changed = new Map([
    ["src/a.ts", [1, 2, 3, 99]],
    ["docs/readme.ts", [1]],
  ]);
  const result = diffCoverage(files, changed);
  assert.equal(result.total, 3);
  assert.equal(result.covered, 2);
  assert.equal(result.percent, 66.67);
  assert.deepEqual(result.uncovered, ["src/a.ts:2"]);
  assert.equal(diffCoverage(files, new Map([["src/a.ts", [99]]])).percent, 100);
});

test("checkFloors reports each metric below its floor", () => {
  const floors = { lines: 50, branches: 75, functions: 50, statements: 50 };
  assert.deepEqual(checkFloors({ ...floors }, floors), []);
  const failures = checkFloors({ ...floors, branches: 74.99 }, floors);
  assert.equal(failures.length, 1);
  assert.match(failures[0] ?? "", /branches/);
});

test("a changed in-scope file without an lcov record is reported, not ignored", () => {
  const files = parseLcov(lcov, "/repo");
  const result = diffCoverage(files, new Map([["src/new.ts", [1, 2]]]));
  assert.deepEqual(result.missing, ["src/new.ts"]);
  assert.deepEqual(diffCoverage(files, new Map([["docs/x.ts", [1]]])).missing, []);
});

test("floorRegressions flags any lowered floor and accepts raises", () => {
  const base = { lines: 36, branches: 45, functions: 32, statements: 36 };
  assert.deepEqual(floorRegressions({ ...base, branches: 50 }, base), []);
  const lowered = floorRegressions({ ...base, functions: 31 }, base);
  assert.equal(lowered.length, 1);
  assert.match(lowered[0] ?? "", /functions/);
});

const total = (pct: number) => ({
  lines: { pct },
  branches: { pct },
  functions: { pct },
  statements: { pct },
});
const floors = { lines: 50, branches: 50, functions: 50, statements: 50 };

test("evaluate passes whole-scope floors alone when there is no base", () => {
  const ok = evaluate({ total: total(60), floors });
  assert.deepEqual(ok.failures, []);
  assert.match(ok.lines.join("\n"), /skipped/);
  assert.equal(evaluate({ total: total(40), floors }).failures.length, 4);
});

test("evaluate fails on a missing record, low diff coverage and lowered floors", () => {
  const diff = ["+++ b/src/a.ts", "@@ -1,0 +2,1 @@", "+++ b/src/new.ts", "@@ -0,0 +1 @@"].join(
    "\n",
  );
  const result = evaluate({
    total: total(60),
    floors: { ...floors, lines: 40 },
    baseFloors: floors,
    lcov,
    diff,
    root: "/repo",
  });
  assert.ok(result.failures.some((f) => /lowered/.test(f)));
  assert.ok(result.failures.some((f) => f === "no lcov record for src/new.ts"));
  assert.ok(result.failures.some((f) => /diff coverage 0%/.test(f)));
});

test("evaluate passes a fully covered diff", () => {
  const diff = ["+++ b/src/a.ts", "@@ -0,0 +1 @@"].join("\n");
  const result = evaluate({ total: total(60), floors, baseFloors: floors, lcov, diff });
  assert.deepEqual(result.failures, []);
});

test("changedDiff disables external diff drivers and fixes prefixes", () => {
  let seen: string[] = [];
  const git = ((_: string, args: string[]) => {
    seen = args;
    return "diff";
  }) as never;
  assert.equal(changedDiff("abc", git), "diff");
  assert.deepEqual(seen, [...DIFF_ARGS, "abc...HEAD"]);
  assert.ok(DIFF_ARGS.includes("--no-ext-diff"));
});

test("baseFloors parses the base ratchet and is undefined when absent", () => {
  const present = (() => JSON.stringify({ floors })) as never;
  const absent = (() => {
    throw new Error("missing");
  }) as never;
  assert.deepEqual(baseFloors("abc", present), floors);
  assert.equal(baseFloors("abc", absent), undefined);
});

function coverageDir(pct: number) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "coverage-gate-"));
  writeFileSync(path.join(dir, "coverage-summary.json"), JSON.stringify({ total: total(pct) }));
  writeFileSync(path.join(dir, "lcov.info"), "");
  return dir;
}

test("main exits 0 at full coverage and 1 below the committed floors", () => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  assert.equal(main([], { COVERAGE_DIR: coverageDir(100) }), 0);
  assert.equal(main([], { COVERAGE_DIR: coverageDir(1) }), 1);
  vi.restoreAllMocks();
});

test("main runs the diff gate against a base ref with no changes", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  assert.equal(main(["--base", "HEAD"], { COVERAGE_DIR: coverageDir(100) }), 0);
  assert.match(String(log.mock.calls.flat().join("\n")), /diff coverage 100%/);
  vi.restoreAllMocks();
});
