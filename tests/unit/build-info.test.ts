import assert from "node:assert/strict";
import { test } from "vitest";
import { resolveBuildInfo } from "../../tools/build-info.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const other = "fedcba9876543210fedcba9876543210fedcba98";
const now = new Date("2026-11-14T10:00:00.000Z");
const base = { now, version: "1.2.3", readHead: () => undefined };

test("prefers BUILD_SHA, CI_SOURCE_SHA, injected HEAD, then GITHUB_SHA", () => {
  const third = "1111111111111111111111111111111111111111";
  const fourth = "2222222222222222222222222222222222222222";
  const env = { BUILD_SHA: sha, CI_SOURCE_SHA: other, GITHUB_SHA: fourth };
  const head = () => third;
  assert.equal(resolveBuildInfo({ ...base, env, readHead: head }).sha, sha);
  assert.equal(
    resolveBuildInfo({ ...base, env: { ...env, BUILD_SHA: "" }, readHead: head }).sha,
    other,
  );
  assert.equal(
    resolveBuildInfo({ ...base, env: { GITHUB_SHA: fourth }, readHead: head }).sha,
    third,
  );
  assert.equal(resolveBuildInfo({ ...base, env: { GITHUB_SHA: fourth } }).sha, fourth);
});

test("falls back to unknown and never echoes malformed values", () => {
  const info = resolveBuildInfo({ ...base, env: { BUILD_SHA: "$(secret)", GITHUB_SHA: "abc" } });
  assert.deepEqual(info, { sha: "unknown", builtAt: now.toISOString(), version: "1.2.3" });
});

test("exposes exactly sha, builtAt and version", () => {
  assert.deepEqual(Object.keys(resolveBuildInfo({ ...base, env: {} })), [
    "sha",
    "builtAt",
    "version",
  ]);
});
