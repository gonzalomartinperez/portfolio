/**
 * Pure fluidity budget logic (PF-M2-8). The Playwright spec measures; this module decides.
 * Thresholds come from docs/master-plan/testing.md; the ratchet file records today's values and
 * fails only on regression beyond a tolerance until the warn window ends (PF-M2-11 enforces it).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Measurement = {
  frames: number;
  frameP95Ms: number;
  frameP99Ms: number;
  loafOver100: number;
  loafMaxMs: number;
  inpMaxMs: number;
  inpP98Ms: number;
};

export type Thresholds = {
  frameP95Ms: number;
  frameP99Ms: number;
  loafOver100: number;
  inpMaxMs: number;
};

export type Tolerance = {
  frameRatio: number;
  frameSlackMs: number;
  loafExtra: number;
  inpRatio: number;
  inpSlackMs: number;
};

export type Ratchet = {
  version: 1;
  mode: "warn" | "enforce";
  /** Warn window start; enforcement begins `enforceAfterDays` later. */
  warnSince: string;
  enforceAfterDays: number;
  thresholds: Thresholds;
  tolerance: Tolerance;
  baseline: {
    source: string;
    note: string;
    measured: Record<string, Measurement>;
  };
};

export const defaultThresholds: Thresholds = {
  frameP95Ms: 20,
  frameP99Ms: 33,
  loafOver100: 0,
  inpMaxMs: 150,
};

export function percentile(values: readonly number[], fraction: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const rank = Math.ceil(fraction * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))] ?? 0;
}

const round = (value: number) => Math.round(value * 100) / 100;

export function summarize(input: {
  frameDeltas: readonly number[];
  loafDurations: readonly number[];
  interactionDurations: readonly number[];
}): Measurement {
  return {
    frames: input.frameDeltas.length,
    frameP95Ms: round(percentile(input.frameDeltas, 0.95)),
    frameP99Ms: round(percentile(input.frameDeltas, 0.99)),
    loafOver100: input.loafDurations.filter((duration) => duration > 100).length,
    loafMaxMs: round(Math.max(0, ...input.loafDurations)),
    inpMaxMs: round(Math.max(0, ...input.interactionDurations)),
    inpP98Ms: round(percentile(input.interactionDurations, 0.98)),
  };
}

export function thresholdMisses(measured: Measurement, thresholds: Thresholds): string[] {
  const misses: string[] = [];
  if (measured.frameP95Ms > thresholds.frameP95Ms)
    misses.push(`frame p95 ${measured.frameP95Ms} ms > ${thresholds.frameP95Ms} ms`);
  if (measured.frameP99Ms > thresholds.frameP99Ms)
    misses.push(`frame p99 ${measured.frameP99Ms} ms > ${thresholds.frameP99Ms} ms`);
  if (measured.loafOver100 > thresholds.loafOver100)
    misses.push(`${measured.loafOver100} LoAF > 100 ms (budget ${thresholds.loafOver100})`);
  if (measured.inpMaxMs > thresholds.inpMaxMs)
    misses.push(`INP proxy ${measured.inpMaxMs} ms > ${thresholds.inpMaxMs} ms`);
  return misses;
}

export function regressions(
  measured: Measurement,
  baseline: Measurement,
  tolerance: Tolerance,
): string[] {
  const found: string[] = [];
  const frameLimit = (value: number) =>
    Math.max(value * tolerance.frameRatio, value + tolerance.frameSlackMs);
  if (measured.frameP95Ms > frameLimit(baseline.frameP95Ms))
    found.push(`frame p95 ${measured.frameP95Ms} ms regressed from ${baseline.frameP95Ms} ms`);
  if (measured.frameP99Ms > frameLimit(baseline.frameP99Ms))
    found.push(`frame p99 ${measured.frameP99Ms} ms regressed from ${baseline.frameP99Ms} ms`);
  if (measured.loafOver100 > baseline.loafOver100 + tolerance.loafExtra)
    found.push(`${measured.loafOver100} LoAF > 100 ms regressed from ${baseline.loafOver100}`);
  const inpLimit = baseline.inpMaxMs * tolerance.inpRatio + tolerance.inpSlackMs;
  if (measured.inpMaxMs > inpLimit)
    found.push(`INP proxy ${measured.inpMaxMs} ms regressed from ${baseline.inpMaxMs} ms`);
  return found;
}

export type Verdict = { failures: string[]; warnings: string[] };

export function enforcementDate(ratchet: Pick<Ratchet, "warnSince" | "enforceAfterDays">): string {
  const start = new Date(`${ratchet.warnSince}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + ratchet.enforceAfterDays);
  return start.toISOString().slice(0, 10);
}

/**
 * Regressions fail. Threshold misses and missing baselines warn until `mode` is `enforce` and the
 * warn window has passed; after that both fail.
 */
export function evaluate(
  key: string,
  measured: Measurement,
  ratchet: Ratchet,
  today: string,
): Verdict {
  const baseline = ratchet.baseline.measured[key];
  const failures = baseline
    ? regressions(measured, baseline, ratchet.tolerance).map((entry) => `${key}: ${entry}`)
    : [];
  const issues = thresholdMisses(measured, ratchet.thresholds).map((entry) => `${key}: ${entry}`);
  if (!baseline) issues.push(`${key}: no baseline recorded (run the record runbook)`);
  const enforcing = ratchet.mode === "enforce" && today >= enforcementDate(ratchet);
  return enforcing
    ? { failures: [...failures, ...issues], warnings: [] }
    : { failures, warnings: issues };
}

export function markdownSummary(
  rows: readonly { key: string; measured: Measurement; verdict: Verdict }[],
): string {
  const lines = [
    "| Scenario | Frames | p95 ms | p99 ms | LoAF >100 ms | INP max ms | Status |",
    "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
  ];
  for (const { key, measured, verdict } of rows) {
    const status = verdict.failures.length
      ? `FAIL: ${verdict.failures.join("; ")}`
      : verdict.warnings.length
        ? `warn: ${verdict.warnings.join("; ")}`
        : "ok";
    lines.push(
      `| ${key} | ${measured.frames} | ${measured.frameP95Ms} | ${measured.frameP99Ms} | ${measured.loafOver100} | ${measured.inpMaxMs} | ${status} |`,
    );
  }
  return `${lines.join("\n")}\n`;
}

export function buildBaseline(
  runs: Record<string, Measurement>,
  previous: Ratchet,
  source: string,
  note: string,
): Ratchet {
  return { ...previous, baseline: { source, note, measured: runs } };
}

export type LaneArtifact = { lane?: string; scenarios?: Record<string, Measurement> };

/** Flatten per-lane artifacts into `lane/scenario` keys; an artifact without a lane is invalid. */
export function collectRuns(artifacts: readonly LaneArtifact[]): Record<string, Measurement> {
  const runs: Record<string, Measurement> = {};
  for (const { lane, scenarios } of artifacts) {
    if (!lane) throw new Error("Fluidity artifact has no lane");
    for (const [scenario, value] of Object.entries(scenarios ?? {}))
      runs[`${lane}/${scenario}`] = value;
  }
  if (!Object.keys(runs).length) throw new Error("No fluidity measurements to record");
  return runs;
}

function main(argv: readonly string[]) {
  const [command, directory, ratchetPath, source, note] = argv;
  if (command !== "record" || !directory || !ratchetPath || !source || !note)
    throw new Error(
      "Usage: fluidity-budget.ts record <artifact-dir> <ratchet.json> <source> <note>",
    );
  const artifacts = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((file) => JSON.parse(readFileSync(path.join(directory, file), "utf8")) as LaneArtifact);
  const previous = JSON.parse(readFileSync(ratchetPath, "utf8")) as Ratchet;
  const next = buildBaseline(collectRuns(artifacts), previous, source, note);
  writeFileSync(ratchetPath, `${JSON.stringify(next, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
