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

/** Midnight UTC, `days` after the day the gate entered warn mode. */
const dayAfterWarn = (days: number) =>
  new Date(Date.parse(`${ratchet.warnSince}T00:00:00Z`) + days * 86_400_000);

test("ratchet stays in warn mode with the recorded 57-day extension to 2027-01-31", () => {
  assert.equal(ratchet.mode, "warn");
  assert.match(ratchet.warnSince, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(ratchet.enforceAfterDays, 57);
  assert.equal(enforceDate(ratchet).getTime(), dayAfterWarn(57).getTime());
  assert.equal(enforceDate(ratchet).toISOString().slice(0, 10), "2027-01-31");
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
  const today = dayAfterWarn(1);
  const warn = reportGate(findings, ratchet, today);
  assert.equal(warn.exitCode, 0);
  assert.match(warn.lines.join("\n"), /warn: panelJsGzBytes 90000 B/);
  assert.equal(reportGate(findings, { ...ratchet, mode: "enforce" }, today).exitCode, 1);
  assert.equal(reportGate([], { ...ratchet, mode: "enforce" }, today).exitCode, 0);
});

test("a warn gate past its window is flagged as overdue", () => {
  assert.equal(reportGate([], ratchet, dayAfterWarn(57)).enforcementOverdue, false);
  const late = reportGate([], ratchet, dayAfterWarn(58));
  assert.equal(late.enforcementOverdue, true);
  assert.equal(late.exitCode, 0);
  assert.match(
    late.lines.join("\n"),
    new RegExp(`enforce was due ${dayAfterWarn(57).toISOString().slice(0, 10)}`),
  );
});

test("gzipBytes measures compressed size", () => {
  assert.ok(gzipBytes("a".repeat(10_000)) < 100);
});
