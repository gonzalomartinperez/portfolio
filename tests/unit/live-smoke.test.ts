import assert from "node:assert/strict";
import { test } from "vitest";
import { buildInfoProblems, pageProblems, waitForSha } from "../../tools/live-smoke.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const other = "fedcba9876543210fedcba9876543210fedcba98";
const now = new Date("2026-11-14T10:00:00.000Z");

const reply = (value: unknown, status = 200) =>
  (async () => new Response(JSON.stringify(value), { status })) as typeof fetch;
const info = (value: string) => ({ sha: value, builtAt: now.toISOString(), version: "1.0.0" });
const noSleep = async () => {};

test("validates the build-info schema and expected SHA", () => {
  const body = JSON.stringify(info(sha));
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

test("waitForSha returns once the expected SHA is live", async () => {
  const result = await waitForSha("https://example.test", sha, {
    budgetMs: 60_000,
    fetcher: reply(info(sha)),
    sleep: noSleep,
  });
  assert.equal(result, "reached");
});

test("waitForSha keeps polling through unknown until the expected SHA appears", async () => {
  const sequence = [info("unknown"), info("unknown"), info(sha)];
  let calls = 0;
  const fetcher = (async () => new Response(JSON.stringify(sequence[calls++]))) as typeof fetch;
  const result = await waitForSha("https://example.test", sha, {
    budgetMs: 60_000,
    fetcher,
    sleep: noSleep,
  });
  assert.equal(result, "reached");
  assert.equal(calls, 3);
});

test("waitForSha reports unknown-sha only when the deadline passes on unknown", async () => {
  const result = await waitForSha("https://example.test", sha, {
    budgetMs: 0,
    fetcher: reply(info("unknown")),
    sleep: noSleep,
  });
  assert.equal(result, "unknown-sha");
});

test("waitForSha times out while another SHA is live", async () => {
  const result = await waitForSha("https://example.test", sha, {
    budgetMs: 0,
    fetcher: reply(info(other)),
    sleep: noSleep,
  });
  assert.equal(result, "timeout");
});
