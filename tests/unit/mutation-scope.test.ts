import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, vi } from "vitest";
import {
  changedMutableFiles,
  globToRegExp,
  isMutable,
  main,
  resolveBase,
  runWithBudget,
} from "../../tools/mutation-scope.ts";

const mutate = ["src/features/*/domain/**/*.ts", "tools/workflow-policy.mjs", "!src/**/skip.ts"];

test("globToRegExp keeps * within a segment and ** across segments", () => {
  assert.equal(globToRegExp("a/*/b.ts").test("a/x/b.ts"), true);
  assert.equal(globToRegExp("a/*/b.ts").test("a/x/y/b.ts"), false);
  assert.equal(globToRegExp("a/**/b.ts").test("a/x/y/b.ts"), true);
  assert.equal(globToRegExp("a/**/b.ts").test("a/b.ts"), true);
  assert.equal(globToRegExp("a.b").test("aXb"), false);
});

test("isMutable honours inclusions and negations", () => {
  assert.equal(isMutable("src/features/hero/domain/cloud-layout.ts", mutate), true);
  assert.equal(isMutable("src/features/hero/domain/skip.ts", mutate), false);
  assert.equal(isMutable("src/features/hero/presentation/hero.tsx", mutate), false);
  assert.equal(isMutable("tools/workflow-policy.mjs", mutate), true);
});

test("changedMutableFiles filters, sorts and de-duplicates; empty when nothing matches", () => {
  const changed = [
    "docs/a.md",
    "tools/workflow-policy.mjs",
    "src/features/hero/domain/cloud-layout.ts",
    "tools/workflow-policy.mjs",
  ];
  assert.deepEqual(changedMutableFiles(changed, mutate), [
    "src/features/hero/domain/cloud-layout.ts",
    "tools/workflow-policy.mjs",
  ]);
  assert.deepEqual(changedMutableFiles(["README.md"], mutate), []);
});

test("the Stryker config scope never reaches UI glue", () => {
  const config = JSON.parse(readFileSync("stryker.config.json", "utf8")) as {
    mutate: string[];
    thresholds: { break: number };
  };
  assert.equal(config.thresholds.break, 60);
  assert.equal(isMutable("src/features/hero/presentation/hero-scene.tsx", config.mutate), false);
  assert.equal(isMutable("src/features/assistant/domain/models.ts", config.mutate), true);
});

test("the mutation ratchet break matches the Stryker config break", () => {
  const config = JSON.parse(readFileSync("stryker.config.json", "utf8"));
  const ratchet = JSON.parse(readFileSync("ratchets/mutation.json", "utf8"));
  assert.equal(ratchet.break.pullRequest, config.thresholds.break);
  assert.equal(ratchet.break.nightly, config.thresholds.break);
  assert.equal(ratchet.thresholds.break, config.thresholds.break);
});

test("resolveBase prefers the argument, ignores empty and all-zero SHAs, then falls back", () => {
  assert.equal(resolveBase("main", { MUTATION_BASE: "abc" }), "main");
  assert.equal(resolveBase(undefined, { MUTATION_BASE: "abc", CI_BASE_SHA: "def" }), "abc");
  assert.equal(resolveBase(undefined, { MUTATION_BASE: "", CI_BASE_SHA: "def" }), "def");
  const zeros = "0".repeat(40);
  assert.equal(resolveBase(undefined, { MUTATION_BASE: zeros, GITHUB_ACTIONS: "true" }), "HEAD~1");
  assert.equal(resolveBase(undefined, { CI_BASE_SHA: "", GITHUB_ACTIONS: "true" }), "HEAD~1");
  assert.equal(resolveBase(undefined, {}), "origin/develop");
});

test("runWithBudget reports a normal exit status", async () => {
  const ok = await runWithBudget(process.execPath, ["-e", "process.exit(0)"], 10_000, 50);
  assert.deepEqual(ok, { timedOut: false, status: 0 });
  const bad = await runWithBudget(process.execPath, ["-e", "process.exit(3)"], 10_000, 50);
  assert.deepEqual(bad, { timedOut: false, status: 3 });
});

test("runWithBudget kills a long-running child and its group when the budget expires", async () => {
  const started = Date.now();
  const result = await runWithBudget(
    process.execPath,
    ["-e", "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
    200,
    200,
  );
  assert.equal(result.timedOut, true);
  assert.ok(Date.now() - started < 10_000);
});

test("main exits 0 with a note when no in-scope file changed", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  assert.equal(await main(["--base", "HEAD"], {}), 0);
  assert.match(log.mock.calls.flat().join("\n"), /nothing to mutate/);
  vi.restoreAllMocks();
});
