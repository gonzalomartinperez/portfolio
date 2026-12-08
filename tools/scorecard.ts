/**
 * Scorecard and ratchet check (PF-M2-11, docs/master-plan/scorecard.md sections 6 and 7).
 *
 * Reads every `ratchets/*.json` and, optionally, a directory of nightly measurement artifacts, then
 * writes `.artifacts/scorecard/scorecard.json` with per-axis inputs and fails when a measured value
 * regresses past its ratchet tolerance or when a gate stays in warn mode past its deadline.
 *
 * Artifact layout (all optional; a missing file is a warning, never a silent pass):
 *   coverage/coverage-summary.json   Vitest json-summary
 *   nightly-mutation/mutation.json   Stryker mutation-testing report
 *   nightly-lighthouse/summary.json  tools/lighthouse-gate.ts summary
 *   nightly-fluidity/<lane>.json     fluidity spec output ({ lane, scenarios })
 *   nightly-a11y/summary.json        { violations: {critical, serious, moderate, minor}, tabStopsToPrimaryCta }
 *   nightly-flake/report.json        tools/flake-report.ts report
 *   nightly-bundle/summary.json      { homeJsGzKiB }
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_WARN_DAYS = 14;
/** The OpenSSF workflow runs weekly (`scorecard.yml`); a result older than two runs is stale. */
export const OSSF_MAX_AGE_DAYS = 14;

export type Json = Record<string, unknown>;
export type Finding = { level: "fail" | "warn"; source: string; message: string };

export interface Measurements {
  coverage?: Record<"lines" | "branches" | "functions" | "statements", number>;
  mutation?: { score: number; killed: number; survived: number; noCoverage: number };
  lighthouse?: Record<string, Record<string, Record<string, number>>>;
  fluidity?: Record<string, Record<string, number>>;
  a11y?: {
    critical: number;
    serious: number;
    moderate: number;
    minor: number;
    tabStops: Record<string, number>;
  };
  flake?: { requiredFlaky: number; failing: number };
  bundle?: { homeJsGzKiB: number };
}

const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const round = (value: number) => Math.round(value * 100) / 100;

/** `YYYY-MM-DD` plus whole days, in UTC. */
export function addDays(date: string, days: number): string {
  const start = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) throw new Error(`Invalid date ${date}`);
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}

const ADR_REFERENCE = /^ADR \d{4}\b/;

/**
 * A ratchet in warn mode must be enforced (or removed) within `enforceAfterDays` (default 14).
 * A longer window is a recorded extension: it needs `reason` and `adr` (ADR 0017). A ratchet with
 * `targetsMode: "advisory"` (mode enforce) enforces its ceilings while its targets only report;
 * it needs the same two fields.
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && ISO_DATE.test(value) && !Number.isNaN(Date.parse(value));

export function warnAgeFindings(ratchets: Record<string, Json>, today: string): Finding[] {
  const findings: Finding[] = [];
  const fail = (source: string, message: string) =>
    findings.push({ level: "fail", source, message });
  if (!isIsoDate(today)) {
    fail("clock", `today must be YYYY-MM-DD, got ${JSON.stringify(today)}`);
    return findings;
  }
  const documented = (ratchet: Json) =>
    typeof ratchet.reason === "string" &&
    ratchet.reason.trim().length > 0 &&
    typeof ratchet.adr === "string" &&
    ADR_REFERENCE.test(ratchet.adr);
  for (const [name, ratchet] of Object.entries(ratchets)) {
    if (ratchet.targetsMode !== undefined) {
      if (ratchet.targetsMode !== "advisory" || ratchet.mode !== "enforce")
        fail(name, 'targetsMode must be "advisory" and only valid together with mode enforce');
      else if (!documented(ratchet))
        fail(name, "targetsMode advisory needs a non-empty reason and an adr like `ADR 0017`");
    }
    if (ratchet.mode !== "warn") continue;
    if (!isIsoDate(ratchet.warnSince)) {
      fail(name, "mode warn without a valid YYYY-MM-DD warnSince");
      continue;
    }
    const configured = ratchet.enforceAfterDays;
    if (
      configured !== undefined &&
      (typeof configured !== "number" || !Number.isInteger(configured) || configured < 0)
    ) {
      fail(name, "enforceAfterDays must be a non-negative integer");
      continue;
    }
    const days = configured ?? DEFAULT_WARN_DAYS;
    if (days > DEFAULT_WARN_DAYS && !documented(ratchet)) {
      fail(
        name,
        `enforceAfterDays ${days} extends the ${DEFAULT_WARN_DAYS}-day default and needs a non-empty reason and an adr like \`ADR 0017\``,
      );
      continue;
    }
    const deadline = addDays(ratchet.warnSince, days);
    if (today > deadline)
      fail(
        name,
        `warn mode since ${ratchet.warnSince} exceeded ${days} days (deadline ${deadline}); switch to enforce`,
      );
  }
  return findings;
}

/** Stryker score: killed and timed-out mutants over those plus survivors and uncovered mutants. */
export function mutationScore(report: unknown): Measurements["mutation"] {
  const counts: Record<string, number> = {};
  const files = isRecord(report) && isRecord(report.files) ? Object.values(report.files) : [];
  for (const file of files) {
    const mutants = isRecord(file) && Array.isArray(file.mutants) ? file.mutants : [];
    for (const mutant of mutants)
      if (isRecord(mutant) && typeof mutant.status === "string")
        counts[mutant.status] = (counts[mutant.status] ?? 0) + 1;
  }
  const killed = (counts.Killed ?? 0) + (counts.Timeout ?? 0);
  const survived = counts.Survived ?? 0;
  const noCoverage = counts.NoCoverage ?? 0;
  const total = killed + survived + noCoverage;
  if (total === 0) return undefined;
  return { score: round((killed / total) * 100), killed, survived, noCoverage };
}

export function coverageMeasurement(summary: unknown): Measurements["coverage"] {
  const total = isRecord(summary) && isRecord(summary.total) ? summary.total : undefined;
  if (!total) return undefined;
  const pct = (key: string) => (isRecord(total[key]) ? num(total[key].pct) : undefined);
  const [lines, branches, functions, statements] = [
    pct("lines"),
    pct("branches"),
    pct("functions"),
    pct("statements"),
  ];
  if (
    lines === undefined ||
    branches === undefined ||
    functions === undefined ||
    statements === undefined
  )
    return undefined;
  return { lines, branches, functions, statements };
}

type Reader = (file: string) => unknown | undefined;

/** Load every artifact that exists under `dir`; the second value lists the ones that do not. */
export function loadMeasurements(
  dir: string,
  read: Reader,
  list: (directory: string) => string[] = () => [],
): { measurements: Measurements; missing: string[] } {
  const measurements: Measurements = {};
  const missing: string[] = [];
  const at = (name: string) => read(path.join(dir, name));
  const need = <T>(name: string, parse: (raw: unknown) => T | undefined): T | undefined => {
    const raw = at(name);
    const value = raw === undefined ? undefined : parse(raw);
    if (value === undefined) missing.push(name);
    return value;
  };
  measurements.coverage = need("coverage/coverage-summary.json", coverageMeasurement);
  measurements.mutation = need("nightly-mutation/mutation.json", mutationScore);
  measurements.lighthouse = need("nightly-lighthouse/summary.json", (raw) =>
    isRecord(raw) && isRecord(raw.results)
      ? (raw.results as Measurements["lighthouse"])
      : undefined,
  );
  const fluidity: Record<string, Record<string, number>> = {};
  for (const name of list(path.join(dir, "nightly-fluidity"))) {
    const raw = at(`nightly-fluidity/${name}`);
    if (!isRecord(raw) || typeof raw.lane !== "string" || !isRecord(raw.scenarios)) continue;
    for (const [scenario, value] of Object.entries(raw.scenarios))
      if (isRecord(value))
        fluidity[`${raw.lane}/${scenario}`] = Object.fromEntries(
          Object.entries(value).filter(
            (entry): entry is [string, number] => num(entry[1]) !== undefined,
          ),
        );
  }
  if (Object.keys(fluidity).length) measurements.fluidity = fluidity;
  else missing.push("nightly-fluidity/*.json");
  measurements.a11y = need("nightly-a11y/summary.json", (raw) => {
    const violations = isRecord(raw) && isRecord(raw.violations) ? raw.violations : undefined;
    if (!violations) return undefined;
    const tabStops =
      isRecord(raw) && isRecord(raw.tabStopsToPrimaryCta) ? raw.tabStopsToPrimaryCta : {};
    return {
      critical: num(violations.critical) ?? 0,
      serious: num(violations.serious) ?? 0,
      moderate: num(violations.moderate) ?? 0,
      minor: num(violations.minor) ?? 0,
      tabStops: Object.fromEntries(
        Object.entries(tabStops).filter(
          (entry): entry is [string, number] => num(entry[1]) !== undefined,
        ),
      ),
    };
  });
  measurements.flake = need("nightly-flake/report.json", (raw) =>
    isRecord(raw) && num(raw.requiredFlaky) !== undefined
      ? {
          requiredFlaky: raw.requiredFlaky as number,
          failing: Array.isArray(raw.failing) ? raw.failing.length : 0,
        }
      : undefined,
  );
  measurements.bundle = need("nightly-bundle/summary.json", (raw) =>
    isRecord(raw) && num(raw.homeJsGzKiB) !== undefined
      ? { homeJsGzKiB: raw.homeJsGzKiB as number }
      : undefined,
  );
  return { measurements, missing };
}

const FLUIDITY_KEYS = [
  ["frameP95Ms", "frame p95"],
  ["frameP99Ms", "frame p99"],
] as const;

/** Regressions against the committed ratchets; a metric without a baseline is never a failure. */
export function regressionFindings(ratchets: Record<string, Json>, m: Measurements): Finding[] {
  const out: Finding[] = [];
  const fail = (source: string, message: string) => out.push({ level: "fail", source, message });

  const floors = ratchets.coverage?.floors;
  if (m.coverage && isRecord(floors))
    for (const [metric, value] of Object.entries(m.coverage)) {
      const floor = num(floors[metric]);
      if (floor !== undefined && value < floor)
        fail("coverage", `${metric} ${value}% is below the ratchet floor ${floor}%`);
    }

  const breakNightly = isRecord(ratchets.mutation?.break)
    ? num(ratchets.mutation.break.nightly)
    : undefined;
  if (m.mutation && breakNightly !== undefined && m.mutation.score < breakNightly)
    fail("mutation", `score ${m.mutation.score} is below the nightly break ${breakNightly}`);

  const lighthouse = ratchets.lighthouse;
  const noise = isRecord(lighthouse?.noise) ? lighthouse.noise : {};
  const baseline = isRecord(lighthouse?.baseline) ? lighthouse.baseline : {};
  if (m.lighthouse)
    for (const [lane, routes] of Object.entries(baseline)) {
      if (!isRecord(routes)) continue;
      for (const [route, base] of Object.entries(routes)) {
        const now = m.lighthouse[lane]?.[route];
        if (!now || !isRecord(base)) continue;
        const label = `${lane} ${route}`;
        for (const [key, drop] of [
          ["perf", "perfDrop"],
          ["a11y", "a11yDrop"],
          ["bp", "bpDrop"],
          ["seo", "seoDrop"],
        ] as const) {
          const b = num(base[key]);
          const allowed = num(noise[drop]) ?? 0;
          const v = num(now[key]);
          if (b !== undefined && v !== undefined && v < b - allowed)
            fail("lighthouse", `${label}: ${key} ${v} dropped from ${b} (allowed ${allowed})`);
        }
        for (const [key, ratio] of [
          ["lcp", "lcpRatio"],
          ["tbt", "tbtRatio"],
        ] as const) {
          const b = num(base[key]);
          const v = num(now[key]);
          const limit = b === undefined ? undefined : b * (1 + (num(noise[ratio]) ?? 0));
          if (v !== undefined && limit !== undefined && v > limit)
            fail("lighthouse", `${label}: ${key} ${Math.round(v)} exceeds ${Math.round(limit)}`);
        }
        const cls = num(now.cls);
        const baseCls = num(base.cls);
        if (cls !== undefined && baseCls !== undefined && cls > baseCls + (num(noise.clsRise) ?? 0))
          fail("lighthouse", `${label}: cls ${cls} rose from ${baseCls}`);
      }
    }

  const tolerance = ratchets.fluidity?.tolerance;
  const fluidityBase =
    isRecord(ratchets.fluidity?.baseline) && isRecord(ratchets.fluidity.baseline.measured)
      ? ratchets.fluidity.baseline.measured
      : {};
  if (m.fluidity && isRecord(tolerance))
    for (const [key, now] of Object.entries(m.fluidity)) {
      const base = fluidityBase[key];
      if (!isRecord(base)) continue;
      for (const [field, label] of FLUIDITY_KEYS) {
        const b = num(base[field]);
        const v = now[field];
        if (b === undefined || v === undefined) continue;
        const limit = Math.max(
          b * (num(tolerance.frameRatio) ?? 1),
          b + (num(tolerance.frameSlackMs) ?? 0),
        );
        if (v > limit) fail("fluidity", `${key}: ${label} ${v} ms regressed from ${b} ms`);
      }
      const loaf = num(base.loafOver100);
      if (loaf !== undefined && (now.loafOver100 ?? 0) > loaf + (num(tolerance.loafExtra) ?? 0))
        fail("fluidity", `${key}: ${now.loafOver100} LoAF > 100 ms regressed from ${loaf}`);
      const inp = num(base.inpMaxMs);
      if (
        inp !== undefined &&
        (now.inpMaxMs ?? 0) >
          inp * (num(tolerance.inpRatio) ?? 1) + (num(tolerance.inpSlackMs) ?? 0)
      )
        fail("fluidity", `${key}: INP ${now.inpMaxMs} ms regressed from ${inp} ms`);
    }

  if (m.a11y) {
    if (m.a11y.critical + m.a11y.serious > 0)
      fail("a11y", `${m.a11y.critical} critical and ${m.a11y.serious} serious axe violations`);
    const allowed = isRecord(ratchets.a11y?.moderate)
      ? Object.values(ratchets.a11y.moderate).reduce<number>((sum, v) => sum + (num(v) ?? 0), 0)
      : undefined;
    if (allowed !== undefined && m.a11y.moderate > allowed)
      fail("a11y", `moderate findings ${m.a11y.moderate} exceed the ratchet total ${allowed}`);
    const stops = isRecord(ratchets.a11y?.tabStopsToPrimaryCta)
      ? ratchets.a11y.tabStopsToPrimaryCta
      : {};
    for (const [key, v] of Object.entries(m.a11y.tabStops)) {
      const b = num(stops[key]);
      if (b !== undefined && v > b) fail("a11y", `${key}: ${v} tab stops exceed ${b}`);
    }
  }

  if (m.flake && m.flake.failing > 0)
    fail(
      "flake",
      `${m.flake.failing} required test(s) failed in every repetition of the flake run`,
    );
  if (m.flake && m.flake.requiredFlaky > 0)
    fail("flake", `${m.flake.requiredFlaky} required test(s) flaky in the nightly repeat run`);
  return out;
}

type Kind = "min" | "max" | "bool";
interface Criterion {
  id: string;
  weight: number;
  kind: Kind;
  target?: number;
  value: (
    m: Measurements,
    ratchets: Record<string, Json>,
    root: Presence,
  ) => number | boolean | undefined;
}
export type Presence = (file: string) => boolean;

/** Criterion ratio in [0, 1]: floors use measured/target, ceilings target/measured, booleans 0 or 1. */
export function ratio(kind: Kind, value: number | boolean, target = 0): number {
  if (kind === "bool") return value ? 1 : 0;
  const v = Number(value);
  if (kind === "min") return target <= 0 ? 1 : Math.min(1, Math.max(0, v / target));
  if (v <= target) return 1;
  return target <= 0 ? 0 : Math.min(1, target / v);
}

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
const lane = (m: Measurements, name: string, key: string) =>
  Object.values(m.lighthouse?.[name] ?? {})
    .map((route) => num(route[key]))
    .filter((v): v is number => v !== undefined);
const fluid = (m: Measurements, key: string) =>
  Object.values(m.fluidity ?? {})
    .map((v) => v[key])
    .filter((v): v is number => v !== undefined);
const worst = (values: number[]) => (values.length ? Math.max(...values) : undefined);

/**
 * Criteria per automatic axis, weights from scorecard.md section 7 (diff coverage is a PR-only
 * criterion and CI duration needs `gh run list`, so neither is a nightly input; weights renormalize).
 */
export const CRITERIA: Record<string, { judged?: boolean; criteria: Criterion[] }> = {
  D3: {
    criteria: [
      {
        id: "lineCoverage",
        weight: 0.15,
        kind: "min",
        target: 90,
        value: (m) => m.coverage?.lines,
      },
      {
        id: "branchCoverage",
        weight: 0.15,
        kind: "min",
        target: 85,
        value: (m) => m.coverage?.branches,
      },
      {
        id: "mutationScore",
        weight: 0.25,
        kind: "min",
        target: 75,
        value: (m) => m.mutation?.score,
      },
      {
        id: "flakeFree",
        weight: 0.15,
        kind: "bool",
        value: (m) => (m.flake ? m.flake.requiredFlaky === 0 && m.flake.failing === 0 : undefined),
      },
      {
        id: "propertySuites",
        weight: 0.2,
        kind: "bool",
        value: (_m, _r, has) => has("tests/unit/properties"),
      },
    ],
  },
  D5: {
    criteria: [
      {
        id: "ossfScorecard",
        weight: 1,
        kind: "min",
        target: 10,
        value: (_m, r) => num(r["ossf-scorecard"]?.score),
      },
    ],
  },
  D6: {
    criteria: [
      {
        id: "lighthousePerf",
        weight: 0.35,
        kind: "min",
        target: 0.9,
        value: (m) => mean(lane(m, "no3d", "perf")),
      },
      {
        id: "bundleHomeJsKiB",
        weight: 0.25,
        kind: "max",
        target: 110,
        value: (m) => m.bundle?.homeJsGzKiB,
      },
      {
        id: "lcpMs",
        weight: 0.15,
        kind: "max",
        target: 2000,
        value: (m) => worst(lane(m, "no3d", "lcp")),
      },
      {
        id: "tbtMs",
        weight: 0.05,
        kind: "max",
        target: 200,
        value: (m) => worst(lane(m, "no3d", "tbt")),
      },
      {
        id: "cls",
        weight: 0.05,
        kind: "max",
        target: 0.05,
        value: (m) => worst(lane(m, "no3d", "cls")),
      },
      {
        id: "frameP95Ms",
        weight: 0.05,
        kind: "max",
        target: 20,
        value: (m) => worst(fluid(m, "frameP95Ms")),
      },
      {
        id: "loafOver100",
        weight: 0.05,
        kind: "max",
        target: 0,
        value: (m) => worst(fluid(m, "loafOver100")),
      },
      {
        id: "inpMs",
        weight: 0.05,
        kind: "max",
        target: 150,
        value: (m) => worst(fluid(m, "inpMaxMs")),
      },
    ],
  },
  // Judgement axis: automatic inputs only set the evidence checklist, the score is the evaluator's.
  P3: {
    judged: true,
    criteria: [
      {
        id: "seriousCritical",
        weight: 0.5,
        kind: "max",
        target: 0,
        value: (m) => (m.a11y ? m.a11y.critical + m.a11y.serious : undefined),
      },
      { id: "moderate", weight: 0.5, kind: "max", target: 0, value: (m) => m.a11y?.moderate },
    ],
  },
};

export interface AxisResult {
  name: string;
  baseline: unknown;
  target: unknown;
  measured: number | null;
  partialScore: number | null;
  coverage: number;
  evaluatorOnly: boolean;
  inputs: Record<
    string,
    { value: number | boolean | null; target?: number; ratio: number | null; weight: number }
  >;
}

export function buildAxes(
  skeleton: Json,
  ratchets: Record<string, Json>,
  m: Measurements,
  has: Presence,
): Record<string, AxisResult> {
  const axes: Record<string, AxisResult> = {};
  const source = isRecord(skeleton.axes) ? skeleton.axes : {};
  for (const [id, raw] of Object.entries(source)) {
    const axis = isRecord(raw) ? raw : {};
    const spec = CRITERIA[id];
    const inputs: AxisResult["inputs"] = {};
    let weightTotal = 0;
    let weightMeasured = 0;
    let weighted = 0;
    for (const criterion of spec?.criteria ?? []) {
      const value = criterion.value(m, ratchets, has);
      const r = value === undefined ? null : ratio(criterion.kind, value, criterion.target);
      inputs[criterion.id] = {
        value: value ?? null,
        ...(criterion.target === undefined ? {} : { target: criterion.target }),
        ratio: r === null ? null : round(r),
        weight: criterion.weight,
      };
      weightTotal += criterion.weight;
      if (r !== null) {
        weightMeasured += criterion.weight;
        weighted += criterion.weight * r;
      }
    }
    const partial = weightMeasured > 0 ? round((weighted / weightMeasured) * 100) : null;
    const complete = weightTotal > 0 && weightMeasured === weightTotal;
    axes[id] = {
      name: String(axis.name ?? id),
      baseline: axis.baseline ?? null,
      target: axis.target ?? null,
      measured: complete && !spec?.judged ? partial : null,
      partialScore: partial,
      coverage: weightTotal > 0 ? round(weightMeasured / weightTotal) : 0,
      evaluatorOnly: !spec || Boolean(spec.judged),
      inputs,
    };
  }
  return axes;
}

export function summaryTable(
  axes: Record<string, AxisResult>,
  findings: Finding[],
  missing: string[],
): string {
  const rows = [
    "| Axis | Name | Baseline | Measured | Inputs measured | Source |",
    "| --- | --- | ---: | ---: | ---: | --- |",
  ];
  for (const [id, axis] of Object.entries(axes))
    rows.push(
      `| ${id} | ${axis.name} | ${axis.baseline ?? "-"} | ${axis.measured ?? axis.partialScore ?? "-"}${axis.measured === null && axis.partialScore !== null ? " (partial)" : ""} | ${Math.round(axis.coverage * 100)}% | ${axis.evaluatorOnly ? "evaluator" : "automatic"} |`,
    );
  const lines = [...rows, ""];
  if (missing.length) lines.push(`Missing artifacts: ${missing.join(", ")}`, "");
  if (findings.length) {
    lines.push("| Level | Source | Finding |", "| --- | --- | --- |");
    for (const f of findings) lines.push(`| ${f.level} | ${f.source} | ${f.message} |`);
  } else lines.push("No ratchet findings.");
  return `${lines.join("\n")}\n`;
}

function readJson(file: string): unknown | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

export function readRatchets(dir: string): Record<string, Json> {
  const ratchets: Record<string, Json> = {};
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json")) continue;
    const data = readJson(path.join(dir, file));
    if (!isRecord(data)) throw new Error(`${path.join(dir, file)} is not a JSON object`);
    ratchets[file.slice(0, -".json".length)] = data;
  }
  return ratchets;
}

/** Inputs `--require` can turn from warnings into failures, by the artifact path they come from. */
export const REQUIRED_INPUTS: Record<string, string[]> = {
  coverage: ["coverage/"],
  mutation: ["nightly-mutation/"],
  lighthouse: ["nightly-lighthouse/"],
  flake: ["nightly-flake/"],
  fluidity: ["nightly-fluidity/"],
  a11y: ["nightly-a11y/"],
  bundle: ["nightly-bundle/"],
};

/**
 * An OpenSSF result counts for D5 only when its date is valid and at most OSSF_MAX_AGE_DAYS old.
 * Returns the ratchets with a stale or undated score removed, plus a finding that says why.
 */
export function freshOssf(
  ratchets: Record<string, Json>,
  today: string,
): { ratchets: Record<string, Json>; findings: Finding[] } {
  const entry = ratchets["ossf-scorecard"];
  if (!entry || num(entry.score) === undefined) return { ratchets, findings: [] };
  let fresh = false;
  try {
    fresh =
      typeof entry.date === "string" &&
      addDays(entry.date, OSSF_MAX_AGE_DAYS) >= today &&
      entry.date <= today;
  } catch {
    fresh = false;
  }
  if (fresh) return { ratchets, findings: [] };
  const { score: _stale, ...rest } = entry;
  return {
    ratchets: { ...ratchets, "ossf-scorecard": rest },
    findings: [
      {
        level: "warn",
        source: "ossf-scorecard",
        message: `result dated ${String(entry.date ?? "unknown")} is older than ${OSSF_MAX_AGE_DAYS} days (or undated); not counted for D5`,
      },
    ],
  };
}

const flag = (args: string[], name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

export function main(
  args: string[],
  env: Record<string, string | undefined> = process.env,
  log: (line: string) => void = console.log,
): number {
  const today = flag(args, "--today") ?? new Date().toISOString().slice(0, 10);
  const ratchets = readRatchets(flag(args, "--ratchets") ?? "ratchets");
  const findings = warnAgeFindings(ratchets, today);
  let table = "";
  const artifacts = flag(args, "--artifacts");
  if (!args.includes("--ratchets-only")) {
    const measured = artifacts
      ? loadMeasurements(artifacts, readJson, (directory) =>
          existsSync(directory)
            ? readdirSync(directory)
                .filter((n) => n.endsWith(".json"))
                .sort()
            : [],
        )
      : { measurements: {} as Measurements, missing: ["--artifacts not given"] };
    const required = (flag(args, "--require") ?? "").split(",").filter(Boolean);
    for (const file of measured.missing)
      findings.push({
        level:
          required.length > 0 && file.startsWith("--")
            ? "fail"
            : required.some((key) => REQUIRED_INPUTS[key]?.some((p) => file.startsWith(p)))
              ? "fail"
              : "warn",
        source: "artifacts",
        message: `missing ${file}`,
      });
    for (const key of required)
      if (!REQUIRED_INPUTS[key])
        findings.push({ level: "fail", source: "artifacts", message: `unknown --require ${key}` });
    findings.push(...regressionFindings(ratchets, measured.measurements));
    const ossf = freshOssf(ratchets, today);
    findings.push(...ossf.findings);
    const skeleton = ratchets.scorecard ?? {};
    const axes = buildAxes(skeleton, ossf.ratchets, measured.measurements, existsSync);
    const eventSha = env.GITHUB_SHA || null;
    const candidateSha = env.CANDIDATE_SHA || env.CI_SOURCE_SHA || eventSha;
    const incomplete = measured.missing.length > 0 || ossf.findings.length > 0;
    table = summaryTable(axes, findings, measured.missing);
    const out = flag(args, "--out") ?? ".artifacts/scorecard/scorecard.json";
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(
      out,
      `${JSON.stringify(
        {
          version: 1,
          rubrics: skeleton.rubrics ?? null,
          date: today,
          sha: candidateSha,
          eventSha,
          shaDiffers: Boolean(candidateSha && eventSha && candidateSha !== eventSha),
          candidateRefSha: env.CANDIDATE_REF_SHA || null,
          ratchets: Object.fromEntries(
            Object.entries(ratchets).map(([name, r]) => [
              name,
              { mode: r.mode ?? null, warnSince: r.warnSince ?? null },
            ]),
          ),
          axes,
          measurements: measured.measurements,
          findings,
          verdict: findings.some((f) => f.level === "fail")
            ? "fail"
            : incomplete
              ? "incomplete"
              : "pass",
        },
        null,
        2,
      )}\n`,
    );
  } else {
    table = findings.length
      ? summaryTable({}, findings, [])
      : "Ratchet warn-age check: no gate in warn mode past its deadline.\n";
  }
  log(table);
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      writeFileSync(env.GITHUB_STEP_SUMMARY, `### Scorecard\n\n${table}`, { flag: "a" });
    } catch {
      // The summary is advisory; never fail the check for it.
    }
  }
  return findings.some((f) => f.level === "fail") ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
