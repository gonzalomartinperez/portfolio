/**
 * Mobile-GPU proxy results (PF-M2-16): pure summary and comparison logic plus the release-lane check.
 *
 *   node tools/gpu-proxy.ts check [<dir>] [<ratchet>]   compare .artifacts/gpu-proxy/*.json with the baseline
 *   node tools/gpu-proxy.ts record <dir> <ratchet> <release>   store the run as the next baseline
 *
 * The lane measures frame p95 and LoAF on software GL, so it is a regression proxy against the
 * previous release (`ratchets/gpu-proxy.json`), not a mobile GPU benchmark. The owner device
 * checklist stays a manual M5 and M7 step.
 */
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface GpuMeasurement {
  frames: number;
  frameP95Ms: number;
  /** null where the engine has no Long Animation Frame API (WebKit). */
  loafOver100: number | null;
}

export interface GpuTolerance {
  frameRatio: number;
  frameSlackMs: number;
  loafExtra: number;
}

export interface GpuRatchet {
  version: 1;
  tolerance: GpuTolerance;
  baseline: { release: string | null; measured: Record<string, GpuMeasurement> };
}

export interface GpuArtifact {
  key: string;
  measured: GpuMeasurement;
}

export function percentile(values: readonly number[], fraction: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(fraction * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))] ?? 0;
}

export function summarize(
  frameDeltas: readonly number[],
  loafDurations: readonly number[] | null,
): GpuMeasurement {
  return {
    frames: frameDeltas.length,
    frameP95Ms: Math.round(percentile(frameDeltas, 0.95) * 100) / 100,
    loafOver100: loafDurations ? loafDurations.filter((d) => d > 100).length : null,
  };
}

/** Regressions of one run against the previous release; an empty baseline never fails. */
export function compare(
  key: string,
  current: GpuMeasurement,
  baseline: GpuMeasurement | undefined,
  tolerance: GpuTolerance,
): { failures: string[]; notes: string[] } {
  if (!baseline) return { failures: [], notes: [`${key}: no baseline from a previous release`] };
  const failures: string[] = [];
  const limit = Math.max(
    baseline.frameP95Ms * tolerance.frameRatio,
    baseline.frameP95Ms + tolerance.frameSlackMs,
  );
  if (current.frameP95Ms > limit)
    failures.push(
      `${key}: frame p95 ${current.frameP95Ms} ms regressed from ${baseline.frameP95Ms} ms (limit ${Math.round(limit * 100) / 100})`,
    );
  if (
    current.loafOver100 !== null &&
    baseline.loafOver100 !== null &&
    current.loafOver100 > baseline.loafOver100 + tolerance.loafExtra
  )
    failures.push(
      `${key}: ${current.loafOver100} LoAF > 100 ms regressed from ${baseline.loafOver100}`,
    );
  return { failures, notes: [] };
}

export function evaluateRun(artifacts: readonly GpuArtifact[], ratchet: GpuRatchet) {
  const failures: string[] = [];
  const notes: string[] = [];
  for (const { key, measured } of artifacts) {
    const result = compare(key, measured, ratchet.baseline.measured[key], ratchet.tolerance);
    failures.push(...result.failures);
    notes.push(...result.notes);
  }
  if (!artifacts.length) failures.push("no gpu-proxy measurements were produced");
  const seen = new Set(artifacts.map((artifact) => artifact.key));
  for (const key of Object.keys(ratchet.baseline.measured))
    if (!seen.has(key)) failures.push(`${key}: baseline exists but this run produced no result`);
  return { failures, notes };
}

export function markdownSummary(artifacts: readonly GpuArtifact[], failures: readonly string[]) {
  const rows = [
    "| Lane | Frames | Frame p95 ms | LoAF > 100 ms |",
    "| --- | ---: | ---: | ---: |",
    ...artifacts.map(
      ({ key, measured }) =>
        `| ${key} | ${measured.frames} | ${measured.frameP95Ms} | ${measured.loafOver100 ?? "n/a"} |`,
    ),
  ];
  return `${rows.join("\n")}\n\n${failures.length ? failures.map((f) => `- FAIL ${f}`).join("\n") : "No regression against the previous release."}\n`;
}

export function readArtifacts(dir: string): GpuArtifact[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), "utf8")) as GpuArtifact);
}

export function main(
  args: string[],
  env: Record<string, string | undefined> = process.env,
  log: (line: string) => void = console.log,
): number {
  const [command, dir = ".artifacts/gpu-proxy", ratchetPath = "ratchets/gpu-proxy.json"] = args;
  if (command !== "check" && command !== "record") {
    console.error("Usage: gpu-proxy.ts check [dir] [ratchet] | record <dir> <ratchet> <release>");
    return 1;
  }
  const ratchet = JSON.parse(readFileSync(ratchetPath, "utf8")) as GpuRatchet;
  const artifacts = readArtifacts(dir);
  if (command === "record") {
    const release = args[3];
    if (!release || !artifacts.length) {
      console.error("gpu-proxy: record needs a release label and measurements");
      return 1;
    }
    ratchet.baseline = {
      release,
      measured: Object.fromEntries(artifacts.map((a) => [a.key, a.measured])),
    };
    writeFileSync(ratchetPath, `${JSON.stringify(ratchet, null, 2)}\n`);
    return 0;
  }
  const { failures, notes } = evaluateRun(artifacts, ratchet);
  const summary = markdownSummary(artifacts, failures);
  log(summary);
  for (const note of notes) log(`note: ${note}`);
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### Mobile-GPU proxy\n\n${summary}`);
  return failures.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
