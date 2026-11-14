import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { changedMutableFiles, globToRegExp, isMutable } from "../../tools/mutation-scope.ts";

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
