// Lighthouse budget and ratchet gate (PF-M2-7, decision PF-D5).
//
// Runs Lighthouse 13.5 directly (no @lhci/cli) against the owned production
// server, mobile form factor with Lighthouse's default simulated throttling,
// takes the median of N runs per route and lane, then compares the medians
// with the per-route budgets (testing.md section 2) and the committed ratchet.
//
// Lanes:
//   default  Chromium with software WebGL (SwiftShader); what a visitor without a GPU gets.
//   no3d     Chromium started with --disable-3d-apis, so the site takes its no-WebGL path.
//            The stable CI gate: SwiftShader inflates TBT to minutes on scene routes.
//
// Warn mode: budget misses are warnings (exit 0); a regression beyond the noise margin
// against the ratchet baseline always fails (exit 1). Enforce mode also fails on budget
// misses. `warnSince` lets PF-M2-11 reject a gate that stays in warn mode for over 14 days.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export const ROUTES = [
  "/",
  "/work",
  "/work/filomena",
  "/work/pequeverso",
  "/about",
  "/cv",
  "/es",
  "/stack",
] as const;

export type Lane = "default" | "no3d";
export const LANES: readonly Lane[] = ["default", "no3d"];

export const LANE_FLAGS: Record<Lane, string[]> = {
  default: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  no3d: ["--disable-3d-apis", "--disable-gpu"],
};

export type Metrics = {
  perf: number;
  a11y: number;
  bp: number;
  seo: number;
  lcp: number;
  cls: number;
  tbt: number;
};
export type MetricName = keyof Metrics;
export const METRIC_NAMES: readonly MetricName[] = [
  "perf",
  "a11y",
  "bp",
  "seo",
  "lcp",
  "cls",
  "tbt",
];

export type Budgets = {
  perfMin: number;
  a11yMin: number;
  bpMin: number;
  seoMin: number;
  lcpMaxMs: number;
  clsMax: number;
  tbtMaxMs: number;
};

export type Noise = {
  perfDrop: number;
  a11yDrop: number;
  bpDrop: number;
  seoDrop: number;
  lcpRatio: number;
  tbtRatio: number;
  clsRise: number;
};

export type Ratchet = {
  version: 1;
  mode: "warn" | "enforce";
  warnSince: string;
  source: string;
  tool: string;
  date: string;
  runs: Record<string, number>;
  budgets: Budgets;
  noise: Noise;
  baseline: Record<string, Record<string, Metrics>>;
};

export type Finding = {
  kind: "budget" | "regression";
  lane: string;
  route: string;
  message: string;
};

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("median of an empty list");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] as number;
  const high = sorted[middle] as number;
  return sorted.length % 2 === 1 ? high : (low + high) / 2;
}

export function medianMetrics(runs: readonly Metrics[]): Metrics {
  const result = {} as Metrics;
  for (const name of METRIC_NAMES) result[name] = median(runs.map((run) => run[name]));
  return result;
}

export function evaluateBudgets(metrics: Metrics, budgets: Budgets): string[] {
  const misses: string[] = [];
  const atLeast = (name: string, value: number, min: number) => {
    if (value < min) misses.push(`${name} ${value.toFixed(2)} < ${min}`);
  };
  const atMost = (name: string, value: number, max: number, unit: string) => {
    if (value > max)
      misses.push(`${name} ${Math.round(value * 1000) / 1000}${unit} > ${max}${unit}`);
  };
  atLeast("performance", metrics.perf, budgets.perfMin);
  atLeast("accessibility", metrics.a11y, budgets.a11yMin);
  atLeast("best-practices", metrics.bp, budgets.bpMin);
  atLeast("seo", metrics.seo, budgets.seoMin);
  atMost("LCP", metrics.lcp, budgets.lcpMaxMs, " ms");
  atMost("CLS", metrics.cls, budgets.clsMax, "");
  atMost("TBT", metrics.tbt, budgets.tbtMaxMs, " ms");
  return misses;
}

export function evaluateRegressions(current: Metrics, baseline: Metrics, noise: Noise): string[] {
  const found: string[] = [];
  const dropped = (name: string, key: MetricName, allowed: number) => {
    if (baseline[key] - current[key] > allowed + 1e-9)
      found.push(
        `${name} fell ${baseline[key].toFixed(2)} -> ${current[key].toFixed(2)} (allowed -${allowed})`,
      );
  };
  const grew = (name: string, key: MetricName, limit: number, unit: string) => {
    if (current[key] > limit + 1e-9)
      found.push(
        `${name} rose ${Math.round(baseline[key] * 1000) / 1000}${unit} -> ${Math.round(current[key] * 1000) / 1000}${unit} (limit ${Math.round(limit * 1000) / 1000}${unit})`,
      );
  };
  dropped("performance", "perf", noise.perfDrop);
  dropped("accessibility", "a11y", noise.a11yDrop);
  dropped("best-practices", "bp", noise.bpDrop);
  dropped("seo", "seo", noise.seoDrop);
  grew("LCP", "lcp", baseline.lcp * (1 + noise.lcpRatio), " ms");
  grew("TBT", "tbt", baseline.tbt * (1 + noise.tbtRatio), " ms");
  grew("CLS", "cls", baseline.cls + noise.clsRise, "");
  return found;
}

export function evaluateGate(
  results: Record<string, Record<string, Metrics>>,
  ratchet: Ratchet,
): { findings: Finding[]; exitCode: 0 | 1 } {
  const findings: Finding[] = [];
  for (const [lane, routes] of Object.entries(results)) {
    for (const [route, metrics] of Object.entries(routes)) {
      for (const message of evaluateBudgets(metrics, ratchet.budgets))
        findings.push({ kind: "budget", lane, route, message });
      const baseline = ratchet.baseline[lane]?.[route];
      if (baseline) {
        for (const message of evaluateRegressions(metrics, baseline, ratchet.noise))
          findings.push({ kind: "regression", lane, route, message });
      }
    }
  }
  const failing = findings.some(
    (finding) =>
      finding.kind === "regression" || (ratchet.mode === "enforce" && finding.kind === "budget"),
  );
  return { findings, exitCode: failing ? 1 : 0 };
}

type Lhr = {
  categories: Record<string, { score: number | null }>;
  audits: Record<string, { numericValue?: number }>;
};

export function metricsFromLhr(lhr: Lhr): Metrics {
  const score = (id: string) => {
    const value = lhr.categories[id]?.score;
    if (typeof value !== "number") throw new Error(`Lighthouse returned no score for ${id}`);
    return value;
  };
  const value = (id: string) => {
    const numeric = lhr.audits[id]?.numericValue;
    if (typeof numeric !== "number") throw new Error(`Lighthouse returned no value for ${id}`);
    return numeric;
  };
  return {
    perf: score("performance"),
    a11y: score("accessibility"),
    bp: score("best-practices"),
    seo: score("seo"),
    lcp: value("largest-contentful-paint"),
    cls: value("cumulative-layout-shift"),
    tbt: value("total-blocking-time"),
  };
}

type Options = {
  origin?: string;
  routes: string[];
  lanes: Lane[];
  runs: number;
  outDir: string;
  ratchetPath: string;
  update: boolean;
  source?: string;
  defaultLaneRuns?: number;
};

export function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port)
    throw new Error("--origin must be an http://127.0.0.1:<port> loopback server");
  return url.origin;
}

export function runsForLane(
  options: Pick<Options, "runs" | "defaultLaneRuns">,
  lane: Lane,
): number {
  return lane === "default" ? (options.defaultLaneRuns ?? options.runs) : options.runs;
}

export function parseArgs(argv: readonly string[]): Options {
  const options: Options = {
    routes: [...ROUTES],
    lanes: [...LANES],
    runs: 5,
    outDir: ".artifacts/lighthouse",
    ratchetPath: "ratchets/lighthouse.json",
    update: false,
  };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    const next = () => {
      const value = argv[++index];
      if (!value) throw new Error(`${flag} needs a value`);
      return value;
    };
    if (flag === "--origin") options.origin = loopbackOrigin(next());
    else if (flag === "--routes") options.routes = next().split(",");
    else if (flag === "--lanes") options.lanes = next().split(",") as Lane[];
    else if (flag === "--runs") options.runs = Number(next());
    else if (flag === "--out") options.outDir = next();
    else if (flag === "--ratchet") options.ratchetPath = next();
    else if (flag === "--update") options.update = true;
    else if (flag === "--source") options.source = next();
    else if (flag === "--runs-default") options.defaultLaneRuns = Number(next());
    else throw new Error(`Unknown argument ${flag}`);
  }
  if (!Number.isInteger(options.runs) || options.runs < 1)
    throw new Error("--runs must be a positive integer");
  if (
    options.defaultLaneRuns !== undefined &&
    (!Number.isInteger(options.defaultLaneRuns) || options.defaultLaneRuns < 1)
  )
    throw new Error("--runs-default must be a positive integer");
  for (const lane of options.lanes)
    if (!LANES.includes(lane)) throw new Error(`Unknown lane ${lane}`);
  for (const route of options.routes)
    if (!route.startsWith("/")) throw new Error(`Route must start with /: ${route}`);
  return options;
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

function removeProfile(profile: string) {
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Cleanup must never mask the measurement result.
  }
}

async function launchChrome(executable: string, lane: Lane) {
  const port = await freePort();
  const profile = mkdtempSync(path.join(tmpdir(), "portfolio-lighthouse-"));
  const child = spawn(
    executable,
    [
      "--headless=new",
      "--no-sandbox",
      "--no-first-run",
      "--disable-extensions",
      "--disable-background-networking",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      ...LANE_FLAGS[lane],
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let spawnError: Error | undefined;
  child.on("error", (error) => {
    spawnError = error;
  });
  let ready = false;
  for (let attempt = 0; attempt < 100 && !ready; attempt++) {
    try {
      ready = (await fetch(`http://127.0.0.1:${port}/json/version`)).ok;
    } catch {
      // Chromium is still starting.
    }
    if (ready) break;
    if (spawnError || child.exitCode !== null) break;
    await delay(100);
  }
  if (!ready) {
    child.kill("SIGKILL");
    removeProfile(profile);
    throw new Error(
      spawnError
        ? `Chromium failed to start: ${spawnError.message}`
        : `Chromium DevTools was not ready on port ${port} (lane ${lane}, exit code ${child.exitCode})`,
    );
  }
  child.once("exit", () => removeProfile(profile));
  return {
    port,
    async stop() {
      if (child.exitCode === null) {
        child.kill("SIGTERM");
        await delay(500);
        if (child.exitCode === null) child.kill("SIGKILL");
      }
      removeProfile(profile);
    },
  };
}

function slug(route: string): string {
  return route === "/" ? "home" : route.slice(1).replaceAll("/", "-");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const ratchet = JSON.parse(readFileSync(options.ratchetPath, "utf8")) as Ratchet;
  const { chromium } = await import("@playwright/test");
  const executable = chromium.executablePath();
  const { default: lighthouse } = await import("lighthouse");
  const { startTestServer } = await import("./test-server.mjs");
  const port = await freePort();
  const server = options.origin ? undefined : await startTestServer(port);
  const origin = options.origin ?? (server as { origin: string }).origin;
  mkdirSync(options.outDir, { recursive: true });
  const results: Record<string, Record<string, Metrics>> = {};
  const runsUsed: Record<string, number> = {};
  try {
    for (const lane of options.lanes) {
      results[lane] = {};
      const laneRuns = runsForLane(options, lane);
      runsUsed[lane] = laneRuns;
      const chrome = await launchChrome(executable, lane);
      try {
        for (const route of options.routes) {
          const runs: Metrics[] = [];
          const reports: { metrics: Metrics; json: string; html: string }[] = [];
          for (let run = 1; run <= laneRuns; run++) {
            const started = Date.now();
            let attempt = 0;
            let measured: { metrics: Metrics; json: string; html: string } | undefined;
            while (!measured) {
              try {
                const result = await lighthouse(`${origin}${route}`, {
                  port: chrome.port,
                  output: ["json", "html"],
                  logLevel: "error",
                  onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
                  formFactor: "mobile",
                });
                if (!result) throw new Error("Lighthouse returned nothing");
                const [json, html] = result.report as string[];
                measured = {
                  metrics: metricsFromLhr(result.lhr as unknown as Lhr),
                  json: json as string,
                  html: html as string,
                };
              } catch (error) {
                // An incomplete run (page timeout under load) is retried, never scored as zero.
                if (++attempt >= 3) throw error;
                console.log(`${lane} ${route} run ${run}: invalid result, retry ${attempt}`);
              }
            }
            const { metrics } = measured;
            runs.push(metrics);
            reports.push(measured);
            console.log(
              `${lane} ${route} run ${run}/${laneRuns}: perf ${metrics.perf} LCP ${Math.round(metrics.lcp)} TBT ${Math.round(metrics.tbt)} CLS ${metrics.cls.toFixed(3)} (${Math.round((Date.now() - started) / 1000)} s)`,
            );
          }
          const med = medianMetrics(runs);
          results[lane][route] = med;
          const representative = reports.reduce((best, report) =>
            Math.abs(report.metrics.perf - med.perf) < Math.abs(best.metrics.perf - med.perf)
              ? report
              : best,
          );
          const base = path.join(options.outDir, `${lane}-${slug(route)}`);
          writeFileSync(`${base}.json`, representative.json);
          writeFileSync(`${base}.html`, representative.html);
        }
      } finally {
        await chrome.stop();
      }
    }
  } finally {
    await server?.stop();
  }
  writeFileSync(
    path.join(options.outDir, "summary.json"),
    `${JSON.stringify({ runs: runsUsed, results }, null, 2)}\n`,
  );

  if (options.update) {
    for (const [lane, routes] of Object.entries(results)) {
      ratchet.baseline[lane] = { ...ratchet.baseline[lane], ...routes };
    }
    ratchet.runs = { ...ratchet.runs, ...runsUsed };
    if (options.source) ratchet.source = options.source;
    ratchet.date = new Date().toISOString().slice(0, 10);
    writeFileSync(options.ratchetPath, `${JSON.stringify(ratchet, null, 2)}\n`);
    console.log(`Baseline written to ${options.ratchetPath}`);
  }
  const { findings, exitCode } = evaluateGate(results, ratchet);
  for (const finding of findings) {
    const label =
      finding.kind === "regression" ? "FAIL" : ratchet.mode === "enforce" ? "FAIL" : "WARN";
    console.log(`${label} [${finding.lane}] ${finding.route}: ${finding.message}`);
  }
  console.log(
    `Lighthouse gate (${ratchet.mode} mode): ${findings.filter((f) => f.kind === "budget").length} budget misses, ${findings.filter((f) => f.kind === "regression").length} regressions`,
  );
  process.exitCode = options.update ? 0 : exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(2);
  });
}
