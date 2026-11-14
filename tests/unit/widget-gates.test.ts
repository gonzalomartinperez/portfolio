import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import {
  enforceDate,
  evaluateWidget,
  gzipBytes,
  reportGate,
  type WidgetRatchet,
} from "../../tools/widget-gates.ts";

const ratchet = JSON.parse(readFileSync("ratchets/widget.json", "utf8")) as WidgetRatchet;

test("ratchet starts in warn mode with the 14-day enforcement window", () => {
  assert.equal(ratchet.mode, "warn");
  assert.equal(ratchet.warnSince, "2026-11-14");
  assert.equal(ratchet.enforceAfterDays, 14);
  assert.equal(enforceDate(ratchet).toISOString().slice(0, 10), "2026-11-28");
  assert.equal(ratchet.budgets.panelJsGzMaxBytes, 60 * 1024);
  assert.equal(ratchet.budgets.panelCssGzMaxBytes, 8 * 1024);
  assert.equal(ratchet.budgets.launcherGzMaxBytes, 2.5 * 1024);
});

test("evaluators classify ok, near (90%) and over", () => {
  const found = evaluateWidget(
    { panelJsGzBytes: 61441, panelCssGzBytes: 7500, launcherGzBytes: 100, inpMs: 200, loafMs: 101 },
    ratchet.budgets,
    ratchet.warnAtRatio,
  );
  const level = Object.fromEntries(found.map((item) => [item.metric, item.level]));
  assert.deepEqual(level, {
    panelJsGzBytes: "over",
    panelCssGzBytes: "near",
    launcherGzBytes: "ok",
    inpMs: "near",
    loafMs: "over",
  });
});

test("unmeasured metrics are skipped, not treated as passing numbers", () => {
  assert.deepEqual(evaluateWidget({}, ratchet.budgets), []);
  assert.deepEqual(evaluateWidget({ inpMs: 90 }, ratchet.budgets).length, 1);
});

test("warn mode reports misses and exits 0; enforce mode exits 1", () => {
  const findings = evaluateWidget({ panelJsGzBytes: 90_000 }, ratchet.budgets);
  const today = new Date("2026-11-15T00:00:00Z");
  const warn = reportGate(findings, ratchet, today);
  assert.equal(warn.exitCode, 0);
  assert.match(warn.lines.join("\n"), /warn: panelJsGzBytes 90000 B/);
  assert.equal(reportGate(findings, { ...ratchet, mode: "enforce" }, today).exitCode, 1);
  assert.equal(reportGate([], { ...ratchet, mode: "enforce" }, today).exitCode, 0);
});

test("a warn gate past its window is flagged as overdue", () => {
  assert.equal(reportGate([], ratchet, new Date("2026-11-28T00:00:00Z")).enforcementOverdue, false);
  const late = reportGate([], ratchet, new Date("2026-11-29T00:00:00Z"));
  assert.equal(late.enforcementOverdue, true);
  assert.equal(late.exitCode, 0);
  assert.match(late.lines.join("\n"), /enforce was due 2026-11-28/);
});

test("gzipBytes measures compressed size", () => {
  assert.ok(gzipBytes("a".repeat(10_000)) < 100);
});
