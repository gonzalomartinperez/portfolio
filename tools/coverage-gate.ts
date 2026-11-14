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
}

/** Coverage of changed executable in-scope lines; 100 when none changed. */
export function diffCoverage(
  lcov: Map<string, LineHits>,
  changed: Map<string, number[]>,
): DiffCoverage {
  let covered = 0;
  let total = 0;
  const uncovered: string[] = [];
  for (const [file, lines] of changed) {
    if (!inScope(file)) continue;
    const hits = lcov.get(file);
    if (!hits) continue;
    for (const n of lines) {
      const count = hits.get(n);
      if (count === undefined) continue;
      total += 1;
      if (count > 0) covered += 1;
      else uncovered.push(`${file}:${n}`);
    }
  }
  return { covered, total, percent: percent(covered, total), uncovered };
}

/** Messages for every metric below its ratchet floor. */
export function checkFloors(measured: Floors, floors: Floors): string[] {
  return METRICS.filter((metric) => measured[metric] < floors[metric]).map(
    (metric) =>
      `${metric} coverage ${measured[metric]}% is below the ratchet floor ${floors[metric]}%`,
  );
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function main(): number {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf("--base");
  const base = (baseIndex >= 0 ? args[baseIndex + 1] : process.env.CI_BASE_SHA) || "";
  const dir = process.env.COVERAGE_DIR ?? ".artifacts/coverage";
  const total = (
    readJson(path.join(dir, "coverage-summary.json")) as { total: Record<Metric, { pct: number }> }
  ).total;
  const measured = Object.fromEntries(METRICS.map((m) => [m, total[m].pct])) as Floors;
  const ratchet = readJson("ratchets/coverage.json") as { floors: Floors };
  const failures = checkFloors(measured, ratchet.floors);
  console.log(`coverage ${METRICS.map((m) => `${m} ${measured[m]}%`).join(", ")}`);
  if (base) {
    const diff = execFileSync("git", ["diff", "-U0", "--no-color", `${base}...HEAD`], {
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
    const lcov = parseLcov(readFileSync(path.join(dir, "lcov.info"), "utf8"), process.cwd());
    const result = diffCoverage(lcov, parseDiffHunks(diff));
    console.log(
      `diff coverage ${result.percent}% (${result.covered}/${result.total} changed executable lines)`,
    );
    if (result.total > 0 && result.percent < DIFF_COVERAGE_MIN) {
      failures.push(
        `diff coverage ${result.percent}% is below ${DIFF_COVERAGE_MIN}%: ${result.uncovered.slice(0, 20).join(", ")}`,
      );
    }
  } else {
    console.log("diff coverage skipped: no base ref");
  }
  for (const failure of failures) console.error(`coverage-gate: ${failure}`);
  return failures.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
