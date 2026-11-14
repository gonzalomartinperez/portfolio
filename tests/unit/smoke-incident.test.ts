import assert from "node:assert/strict";
import test from "node:test";
import { decideIncident } from "../../tools/smoke-incident.ts";

test("stays quiet below three consecutive failures", () => {
  assert.equal(decideIncident(["failure", "failure", "success"], false), "none");
  assert.equal(decideIncident(["failure"], false), "none");
});

test("opens the issue at the third consecutive failure", () => {
  assert.equal(decideIncident(["failure", "failure", "failure", "success"], false), "open");
});

test("a cancelled or skipped run breaks the streak", () => {
  assert.equal(decideIncident(["failure", "cancelled", "failure", "failure"], false), "none");
  assert.equal(decideIncident(["cancelled", "failure", "failure", "failure"], false), "none");
});

test("does not repeat itself while the incident continues", () => {
  const run = (n: number) => Array<string>(n).fill("failure");
  assert.equal(decideIncident(run(4), true), "none");
  assert.equal(decideIncident(run(5), true), "none");
  assert.equal(decideIncident(run(6), true), "comment");
  assert.equal(decideIncident(run(7), true), "none");
});

test("reopens when failures return after a closed incident", () => {
  assert.equal(decideIncident(["failure", "failure", "failure", "success"], false), "open");
});

test("closes the issue on recovery and ignores recovery without an issue", () => {
  assert.equal(decideIncident(["success", "failure", "failure", "failure"], true), "close");
  assert.equal(decideIncident(["success", "success"], false), "none");
  assert.equal(decideIncident([], true), "none");
});

test("does not reopen an issue closed during an ongoing streak", () => {
  assert.equal(decideIncident(["failure", "failure", "failure", "failure"], false), "none");
});
