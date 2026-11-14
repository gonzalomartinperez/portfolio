import assert from "node:assert/strict";
import { test } from "vitest";
import {
  checkFloors,
  diffCoverage,
  inScope,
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
