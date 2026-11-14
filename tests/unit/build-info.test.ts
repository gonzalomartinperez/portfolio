import assert from "node:assert/strict";
import test from "node:test";
import { resolveBuildInfo } from "../../tools/build-info.ts";
import { buildInfoProblems, pageProblems } from "../../tools/live-smoke.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const other = "fedcba9876543210fedcba9876543210fedcba98";
const now = new Date("2026-11-14T10:00:00.000Z");
const base = { now, version: "1.2.3", readHead: () => undefined };

test("prefers BUILD_SHA, then GITHUB_SHA, then git", () => {
  assert.equal(
    resolveBuildInfo({ ...base, env: { BUILD_SHA: sha, GITHUB_SHA: other }, readHead: () => other })
      .sha,
    sha,
  );
  assert.equal(
    resolveBuildInfo({ ...base, env: { GITHUB_SHA: other }, readHead: () => sha }).sha,
    other,
  );
  assert.equal(resolveBuildInfo({ ...base, env: {}, readHead: () => sha }).sha, sha);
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

test("validates the build-info schema and expected SHA", () => {
  const body = JSON.stringify({ sha, builtAt: now.toISOString(), version: "1.0.0" });
  assert.deepEqual(buildInfoProblems(body, sha), []);
  assert.equal(buildInfoProblems(body, other).length, 1);
  assert.equal(buildInfoProblems("<html>", sha).length, 1);
  assert.ok(buildInfoProblems(JSON.stringify({ sha: "x" })).length >= 3);
});

test("page checks require the landmark and the language marker", () => {
  assert.deepEqual(pageProblems('<html lang="en"><main>', "en"), []);
  assert.deepEqual(pageProblems('<html lang="en"><main><p lang="es">', "es"), []);
  assert.equal(pageProblems("<html><body>", "en").length, 2);
});
