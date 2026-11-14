// Assistant widget performance gates (PF-M2-W; widget plan sections 9 and 11).
//
// Pure evaluators for the panel chunk (<= 60 KB gz JS, 8 KB gz CSS), the launcher payload
// (<= 2.5 KB gz) and INP / long animation frames, plus a CLI that reads a measurements JSON.
// Warn mode (ratchets/widget.json) reports every miss and exits 0; enforce mode exits 1.
// Until PF-M5-W ships the panel chunk there is nothing to measure, so no measurements file
// reports "not measured" and exits 0.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export type WidgetBudgets = {
  panelJsGzMaxBytes: number;
  panelCssGzMaxBytes: number;
  launcherGzMaxBytes: number;
  inpMaxMs: number;
  loafMaxMs: number;
};
export type WidgetRatchet = {
  version: 1;
  mode: "warn" | "enforce";
  warnSince: string;
  enforceAfterDays: number;
  budgets: WidgetBudgets;
  warnAtRatio: number;
};
export type WidgetMeasurements = {
  panelJsGzBytes?: number;
  panelCssGzBytes?: number;
  launcherGzBytes?: number;
  inpMs?: number;
  loafMs?: number;
};
export type GateFinding = {
  metric: string;
  level: "ok" | "near" | "over";
  message: string;
};

export const gzipBytes = (content: string | Uint8Array) => gzipSync(content).byteLength;

export function evaluateMetric(
  metric: string,
  value: number,
  max: number,
  warnAtRatio: number,
  unit: string,
): GateFinding {
  const level = value > max ? "over" : value > max * warnAtRatio ? "near" : "ok";
  return { metric, level, message: `${metric} ${value} ${unit} (budget ${max} ${unit}) ${level}` };
}

export function evaluateWidget(
  measurements: WidgetMeasurements,
  budgets: WidgetBudgets,
  warnAtRatio = 0.9,
): GateFinding[] {
  const rows: [keyof WidgetMeasurements, keyof WidgetBudgets, string][] = [
    ["panelJsGzBytes", "panelJsGzMaxBytes", "B"],
    ["panelCssGzBytes", "panelCssGzMaxBytes", "B"],
    ["launcherGzBytes", "launcherGzMaxBytes", "B"],
    ["inpMs", "inpMaxMs", "ms"],
    ["loafMs", "loafMaxMs", "ms"],
  ];
  return rows.flatMap(([measured, budget, unit]) => {
    const value = measurements[measured];
    return value === undefined
      ? []
      : [evaluateMetric(measured, value, budgets[budget], warnAtRatio, unit)];
  });
}

const dayMs = 86_400_000;
/** First day on which a warn-mode gate must have been switched to enforce. */
export function enforceDate(ratchet: Pick<WidgetRatchet, "warnSince" | "enforceAfterDays">) {
  return new Date(Date.parse(ratchet.warnSince) + ratchet.enforceAfterDays * dayMs);
}

export type GateReport = { exitCode: 0 | 1; lines: string[]; enforcementOverdue: boolean };

export function reportGate(
  findings: readonly GateFinding[],
  ratchet: WidgetRatchet,
  today: Date,
): GateReport {
  const over = findings.filter((finding) => finding.level === "over");
  const enforcementOverdue =
    ratchet.mode === "warn" && today.getTime() > enforceDate(ratchet).getTime();
  const lines = findings.length
    ? findings.map((finding) => `${finding.level === "ok" ? "ok" : "warn"}: ${finding.message}`)
    : ["widget gates: not measured (no panel chunk before PF-M5-W)"];
  if (enforcementOverdue)
    lines.push(
      `warn: gate in warn mode since ${ratchet.warnSince}; enforce was due ${enforceDate(ratchet).toISOString().slice(0, 10)}`,
    );
  return {
    exitCode: ratchet.mode === "enforce" && over.length > 0 ? 1 : 0,
    lines,
    enforcementOverdue,
  };
}

function option(args: readonly string[], name: string) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

export function main(args: readonly string[], today = new Date()) {
  const ratchetPath = option(args, "--ratchet") ?? "ratchets/widget.json";
  const ratchet = JSON.parse(readFileSync(ratchetPath, "utf8")) as WidgetRatchet;
  const measurementsPath = option(args, "--measurements");
  const measurements = measurementsPath
    ? (JSON.parse(readFileSync(measurementsPath, "utf8")) as WidgetMeasurements)
    : {};
  const report = reportGate(
    evaluateWidget(measurements, ratchet.budgets, ratchet.warnAtRatio),
    ratchet,
    today,
  );
  for (const line of report.lines) console.log(line);
  return report.exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
