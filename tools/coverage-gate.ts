import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const DIFF_COVERAGE_MIN = 85;
export const METRICS = ["lines", "branches", "functions", "statements"] as const;
export type Metric = (typeof METRICS)[number];
export type Floors = Record<Metric, number>;
export type LineHits = Map<number, number>;

const SOURCE = /^(?:src\/.+\.(?:ts|tsx)|content\/.+\.ts|tools\/.+\.(?:ts|mjs))$/;
const EXCLUDED = /(?:\.test\.|\.d\.ts$|\/generated\/|(?:^|\/)\.next\/|^tools\/api-contract\/)/;

/** Whether a repository-relative path belongs to the measured coverage scope. */
export function inScope(file: string): boolean {
  return SOURCE.test(file) && !EXCLUDED.test(file);
}

export function percent(covered: number, total: number): number {
  return total === 0 ? 100 : Math.round((covered / total) * 10_000) / 100;
}

/** Parse the DA records of an lcov report into per-file line hit counts. */
export function parseLcov(text: string, root = ""): Map<string, LineHits> {
  const files = new Map<string, LineHits>();
  let current: LineHits | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      let file = line.slice(3);
      if (root && path.isAbsolute(file)) file = path.relative(root, file);
      current = files.get(file) ?? new Map();
      files.set(file, current);
    } else if (line.startsWith("DA:") && current) {
      const [number, hits] = line.slice(3).split(",");
      const n = Number(number);
      const h = Number(hits);
      if (Number.isInteger(n) && Number.isFinite(h))
        current.set(n, Math.max(current.get(n) ?? 0, h));
    } else if (line === "end_of_record") {
      current = undefined;
    }
  }
  return files;
}

/** Added or changed line numbers per file from `git diff -U0` output. */
export function parseDiffHunks(diff: string): Map<string, number[]> {
  const changed = new Map<string, number[]>();
  let file: string | undefined;
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("+++ ")) {
      const target = line.slice(4);
      file = target === "/dev/null" ? undefined : target.replace(/^b\//, "");
    } else if (file && line.startsWith("@@")) {
      const match = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!match) continue;
      const start = Number(match[1]);
      const count = match[2] === undefined ? 1 : Number(match[2]);
      const lines = changed.get(file) ?? [];
      for (let i = 0; i < count; i += 1) lines.push(start + i);
      changed.set(file, lines);
    }
  }
  return changed;
}

export interface DiffCoverage {
  covered: number;
  total: number;
  percent: number;
  uncovered: string[];
  /** In-scope changed files that have no lcov record at all. */
  missing: string[];
}

/** Coverage of changed executable in-scope lines; 100 when none changed. */
export function diffCoverage(
  lcov: Map<string, LineHits>,
  changed: Map<string, number[]>,
): DiffCoverage {
  let covered = 0;
  let total = 0;
  const uncovered: string[] = [];
  const missing: string[] = [];
  for (const [file, lines] of changed) {
    if (!inScope(file)) continue;
    const hits = lcov.get(file);
    if (!hits) {
      missing.push(file);
      continue;
    }
    for (const n of lines) {
      const count = hits.get(n);
      if (count === undefined) continue;
      total += 1;
      if (count > 0) covered += 1;
      else uncovered.push(`${file}:${n}`);
    }
  }
  return { covered, total, percent: percent(covered, total), uncovered, missing };
}

/** Messages for every metric below its ratchet floor. */
export function checkFloors(measured: Floors, floors: Floors): string[] {
  return METRICS.filter((metric) => measured[metric] < floors[metric]).map(
    (metric) =>
      `${metric} coverage ${measured[metric]}% is below the ratchet floor ${floors[metric]}%`,
  );
}

/** Messages for every floor that is lower than the base ref's floor (ratchets only go up). */
export function floorRegressions(floors: Floors, baseFloors: Floors): string[] {
  return METRICS.filter((metric) => floors[metric] < baseFloors[metric]).map(
    (metric) =>
      `ratchet floor for ${metric} was lowered from ${baseFloors[metric]}% to ${floors[metric]}%`,
  );
}

export interface GateInput {
  total: Record<Metric, { pct: number }>;
  floors: Floors;
  /** Floors at the base ref; undefined when the base has no ratchet file. */
  baseFloors?: Floors;
  /** lcov text and unified diff; undefined skips the diff gate. */
  lcov?: string;
  diff?: string;
  root?: string;
}

/** Pure gate evaluation: log lines and failure messages. */
export function evaluate(input: GateInput): { lines: string[]; failures: string[] } {
  const measured = Object.fromEntries(METRICS.map((m) => [m, input.total[m].pct])) as Floors;
  const failures = checkFloors(measured, input.floors);
  const lines = [`coverage ${METRICS.map((m) => `${m} ${measured[m]}%`).join(", ")}`];
  if (input.baseFloors) failures.push(...floorRegressions(input.floors, input.baseFloors));
  if (input.diff === undefined || input.lcov === undefined) {
    lines.push("diff coverage skipped: no base ref");
    return { lines, failures };
  }
  const result = diffCoverage(parseLcov(input.lcov, input.root), parseDiffHunks(input.diff));
  lines.push(
    `diff coverage ${result.percent}% (${result.covered}/${result.total} changed executable lines)`,
  );
  for (const file of result.missing) failures.push(`no lcov record for ${file}`);
  if (result.total > 0 && result.percent < DIFF_COVERAGE_MIN) {
    failures.push(
      `diff coverage ${result.percent}% is below ${DIFF_COVERAGE_MIN}%: ${result.uncovered.slice(0, 20).join(", ")}`,
    );
  }
  return { lines, failures };
}

export const DIFF_ARGS = [
  "diff",
  "-U0",
  "--no-color",
  "--no-ext-diff",
  "--src-prefix=a/",
  "--dst-prefix=b/",
];

export function changedDiff(base: string, git = execFileSync): string {
  return git("git", [...DIFF_ARGS, `${base}...HEAD`], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  }) as string;
}

/** Floors recorded at the base ref, or undefined when it has no ratchet file. */
export function baseFloors(base: string, git = execFileSync): Floors | undefined {
  try {
    const text = git("git", ["show", `${base}:ratchets/coverage.json`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }) as string;
    return (JSON.parse(text) as { floors: Floors }).floors;
  } catch {
    return undefined;
  }
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function main(
  args: string[],
  env: Record<string, string | undefined> = process.env,
): number {
  const baseIndex = args.indexOf("--base");
  const base = (baseIndex >= 0 ? args[baseIndex + 1] : env.CI_BASE_SHA) || "";
  const dir = env.COVERAGE_DIR ?? ".artifacts/coverage";
  const summary = readJson(path.join(dir, "coverage-summary.json")) as GateInput;
  const ratchet = readJson("ratchets/coverage.json") as { floors: Floors };
  const { lines, failures } = evaluate({
    total: (summary as unknown as { total: GateInput["total"] }).total,
    floors: ratchet.floors,
    baseFloors: base ? baseFloors(base) : undefined,
    lcov: base ? readFileSync(path.join(dir, "lcov.info"), "utf8") : undefined,
    diff: base ? changedDiff(base) : undefined,
    root: process.cwd(),
  });
  for (const line of lines) console.log(line);
  for (const failure of failures) console.error(`coverage-gate: ${failure}`);
  return failures.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
