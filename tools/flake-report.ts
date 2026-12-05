/**
 * Flake detector (PF-M2-12, docs/master-plan/testing.md section 5).
 *
 *   node tools/flake-report.ts report <playwright.json> [--out .artifacts/flake/report.json]
 *   node tools/flake-report.ts check [--total <tests>] [--today YYYY-MM-DD]
 *
 * `report` (add `--strict` to fail on flaky or failing tests) parses the Playwright JSON report of a `--repeat-each=5 --retries=0` run: a test is flaky
 * when it passed in some repetitions and failed in others, or passed only after a retry; `expectedStatus` is honoured (an expected failure is not a failure, a pass of a `test.fail` test is an unexpected pass). `check` enforces the quarantine policy
 * (cap and deadlines). The scorecard reads `requiredFlaky` from the report; the "0 flaky over 14 days"
 * window is the history of nightly `nightly-flake` artifacts, not computed here.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadQuarantine, quarantineProblems } from "./quarantine.ts";

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export interface RunCounts {
  key: string;
  title: string;
  project: string;
  file: string;
  passed: number;
  failed: number;
  /** Repetitions that failed an attempt and then passed on a retry (a flake even though the final status is green). */
  retried: number;
  /** Repetitions of an expected failure (test.fail) that passed: a defect, the annotation is stale. */
  unexpectedPass: number;
}

const FAILED = new Set(["failed", "timedOut", "interrupted"]);

/**
 * Per test and project: how many repetitions passed and failed. Outcomes honour Playwright's
 * `expectedStatus`: an expected failure is neutral-green, a pass of a `test.fail` test is an
 * unexpected pass, a failed attempt followed by a passing retry is a flake, skipped runs are ignored.
 */
export function collectRuns(report: unknown): RunCounts[] {
  const byKey = new Map<string, RunCounts>();
  const visit = (suite: unknown, parents: string[]) => {
    if (!isRecord(suite)) return;
    const here =
      typeof suite.title === "string" && suite.title ? [...parents, suite.title] : parents;
    for (const spec of Array.isArray(suite.specs) ? suite.specs : []) {
      if (!isRecord(spec) || typeof spec.title !== "string") continue;
      const file = typeof spec.file === "string" ? spec.file : "";
      for (const test of Array.isArray(spec.tests) ? spec.tests : []) {
        if (!isRecord(test)) continue;
        const results = Array.isArray(test.results) ? test.results : [];
        const last = results.at(-1);
        const status = isRecord(last) ? String(last.status) : "";
        const project = typeof test.projectName === "string" ? test.projectName : "";
        const key = `${project}::${file}::${[...here, spec.title].join(" > ")}`;
        const entry = byKey.get(key) ?? {
          key,
          title: spec.title,
          project,
          file,
          passed: 0,
          failed: 0,
          retried: 0,
          unexpectedPass: 0,
        };
        const expectsFailure =
          test.expectedStatus === "failed" || test.expectedStatus === "timedOut";
        if (status === "passed" && expectsFailure) entry.unexpectedPass += 1;
        else if (FAILED.has(status) && expectsFailure) entry.passed += 1;
        else if (status === "passed") {
          entry.passed += 1;
          if (results.some((result) => isRecord(result) && FAILED.has(String(result.status))))
            entry.retried += 1;
        } else if (FAILED.has(status)) entry.failed += 1;
        byKey.set(key, entry);
      }
    }
    for (const child of Array.isArray(suite.suites) ? suite.suites : []) visit(child, here);
  };
  for (const suite of isRecord(report) && Array.isArray(report.suites) ? report.suites : [])
    visit(suite, []);
  return [...byKey.values()];
}

export interface FlakeReport {
  version: 1;
  generatedAt: string;
  total: number;
  /** Required tests that passed in some repetitions and failed in others, or that needed a retry. */
  flaky: RunCounts[];
  /** Tests marked `test.fail` that passed (the annotation is stale or the defect is fixed). */
  unexpectedPasses: RunCounts[];
  /** Tests that failed in every repetition (broken, not flaky). */
  failing: RunCounts[];
  requiredFlaky: number;
}

export function buildReport(runs: readonly RunCounts[], generatedAt: string): FlakeReport {
  const flaky = runs.filter((run) => (run.passed > 0 && run.failed > 0) || run.retried > 0);
  const unexpectedPasses = runs.filter((run) => run.unexpectedPass > 0);
  const failing = runs.filter((run) => run.passed === 0 && run.failed > 0);
  return {
    version: 1,
    generatedAt,
    total: runs.length,
    flaky,
    unexpectedPasses,
    failing,
    requiredFlaky: flaky.length,
  };
}

export function markdownSummary(report: FlakeReport): string {
  const rows = [
    `Flake run: ${report.total} test and project pairs, ${report.requiredFlaky} flaky, ${report.failing.length} consistently failing, ${report.unexpectedPasses.length} unexpected pass(es).`,
  ];
  if (report.flaky.length) {
    rows.push("", "| Flaky test | Project | Passed | Failed |", "| --- | --- | ---: | ---: |");
    for (const run of report.flaky)
      rows.push(`| ${run.title} | ${run.project} | ${run.passed} | ${run.failed} |`);
  }
  return `${rows.join("\n")}\n`;
}

const flag = (args: string[], name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

/** Number of tests the default Playwright config lists (only used when the quarantine is not empty). */
function listedTests(): number {
  const output = execFileSync("npx", ["playwright", "test", "--list", "--reporter=json"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return new Set(collectRuns(JSON.parse(output)).map((run) => run.key)).size;
}

export function main(
  args: string[],
  env: Record<string, string | undefined> = process.env,
  log: (line: string) => void = console.log,
): number {
  const [command, input] = args;
  const today = flag(args, "--today") ?? new Date().toISOString().slice(0, 10);
  if (command === "report" && input) {
    const report = buildReport(
      collectRuns(JSON.parse(readFileSync(input, "utf8"))),
      new Date().toISOString(),
    );
    const out = flag(args, "--out") ?? ".artifacts/flake/report.json";
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
    const summary = markdownSummary(report);
    log(summary);
    if (env.GITHUB_STEP_SUMMARY)
      appendFileSync(env.GITHUB_STEP_SUMMARY, `### Flake detector\n\n${summary}`);
    if (report.total === 0) {
      console.error("flake-report: the Playwright report contains no tests");
      return 1;
    }
    // The scorecard turns requiredFlaky into a regression; --strict makes this step fail itself.
    return args.includes("--strict") &&
      (report.requiredFlaky || report.failing.length || report.unexpectedPasses.length)
      ? 1
      : 0;
  }
  if (command === "check") {
    const entries = loadQuarantine(flag(args, "--file"));
    const given = flag(args, "--total");
    const total = given ? Number(given) : entries.length ? listedTests() : 0;
    const problems = quarantineProblems(entries, total, today);
    for (const problem of problems) console.error(`quarantine: ${problem}`);
    log(
      `quarantine: ${entries.length} entr${entries.length === 1 ? "y" : "ies"}, ${problems.length} problem(s)`,
    );
    return problems.length ? 1 : 0;
  }
  console.error(
    "Usage: flake-report.ts report <playwright.json> [--out file] | check [--total n] [--today date]",
  );
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
