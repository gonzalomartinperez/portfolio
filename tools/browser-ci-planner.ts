import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// BROWSER_LANE=pr plans only the @journey lane (see playwright.config.ts) in four shards;
// any other value plans the full matrix in eight.
export const PR_LANE_SHARDS = 4;
export const FULL_LANE_SHARDS = 8;

/** Playwright's JSON discovery report is untrusted; parseDiscovery validates what it reads. */
// biome-ignore lint/suspicious/noExplicitAny: validated by runtime guards in parseDiscovery
type Json = any;
type DiscoveredTest = { identity: string; project: string; file: string; selector: string };
type WeightedTest = DiscoveredTest & { seconds: number; estimated: boolean };
type Shard = { shard: number; seconds: number; tests: WeightedTest[] };

const separator = " › ";
const compare = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);

function browserFile(file: unknown, rootDir: unknown) {
  if (typeof file !== "string") throw new Error("Discovery has no test file");
  const normalized = file.replaceAll("\\", "/");
  const marker = normalized.indexOf("tests/browser/");
  const relative =
    marker >= 0
      ? normalized.slice(marker)
      : typeof rootDir === "string" &&
          /(?:^|\/)tests\/browser\/?$/u.test(rootDir.replaceAll("\\", "/")) &&
          !path.isAbsolute(normalized)
        ? `tests/browser/${normalized}`
        : normalized;
  if (
    !relative.startsWith("tests/browser/") ||
    !relative.endsWith(".spec.ts") ||
    relative.split("/").includes("..")
  ) {
    throw new Error(`Unexpected browser test file: ${file}`);
  }
  return relative;
}

export function parseDiscovery(report: Json) {
  if (!report || !Array.isArray(report.suites) || report.errors?.length) {
    throw new Error("Invalid or unsuccessful Playwright discovery");
  }
  const discovered: DiscoveredTest[] = [];
  const identities = new Set();
  function visit(suite: Json, titles: string[] | null) {
    if (suite?.parallelMode === "serial" || suite?.mode === "serial") {
      throw new Error("Serial suites need whole-suite scheduling");
    }
    if (
      !suite ||
      (suite.specs !== undefined && !Array.isArray(suite.specs)) ||
      (suite.suites !== undefined && !Array.isArray(suite.suites))
    ) {
      throw new Error("Malformed Playwright suite");
    }
    // Playwright's outer file suite names are not part of test title paths.
    const nestedTitles = titles === null ? [] : [...titles, suite.title];
    for (const spec of suite.specs ?? []) {
      const file = browserFile(spec.file ?? suite.file, report.config?.rootDir);
      const titlePath = [...nestedTitles, spec.title];
      if (
        titlePath.some(
          (title: unknown) => typeof title !== "string" || !title || /[\r\n›]/u.test(title),
        )
      ) {
        throw new Error("Test titles must be unambiguous single-line selectors");
      }
      if (!Array.isArray(spec.tests) || !spec.tests.length) {
        throw new Error("Discovered specification has no project tests");
      }
      for (const test of spec.tests) {
        const project = test.projectName;
        if (typeof project !== "string" || !project || /[\r\n›[\]]/u.test(project)) {
          throw new Error("Discovered test has an invalid project name");
        }
        const identity = [project, file, ...titlePath].join(separator);
        if (identities.has(identity)) throw new Error(`Duplicate test identity: ${identity}`);
        identities.add(identity);
        discovered.push({
          identity,
          project,
          file,
          selector: `[${project}]${separator}${[file.slice("tests/browser/".length), ...titlePath].join(separator)}`,
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child, nestedTitles);
  }
  for (const suite of report.suites) visit(suite, null);
  if (!discovered.length) throw new Error("Playwright discovery selected no browser tests");
  return discovered.sort((left, right) => compare(left.identity, right.identity));
}

function median(values: number[]) {
  const ordered = [...values].sort((left, right) => left - right);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

export function planShards(
  discovered: DiscoveredTest[],
  timings: Record<string, number>,
  shardCount = 8,
): Shard[] {
  if (!Number.isInteger(shardCount) || shardCount < 1) throw new Error("Invalid shard count");
  if (
    !discovered.length ||
    new Set(discovered.map((test) => test.identity)).size !== discovered.length
  ) {
    throw new Error("Scheduling needs nonempty, unique discovered tests");
  }
  if (!timings || typeof timings !== "object" || Array.isArray(timings)) {
    throw new Error("Timing baseline must be an identity-to-seconds object");
  }
  const valid = Object.entries(timings).filter(
    ([, seconds]) => Number.isFinite(seconds) && seconds > 0,
  );
  const fileSamples = new Map<string, number[]>();
  const projectSamples = new Map<string, number[]>();
  for (const [identity, seconds] of valid) {
    const [project, file, ...title] = identity.split(separator);
    if (!project || !file?.startsWith("tests/browser/") || !title.length) continue;
    const targets: [Map<string, number[]>, string][] = [
      [fileSamples, `${project}${separator}${file}`],
      [projectSamples, project],
    ];
    for (const [samples, key] of targets) {
      const values = samples.get(key) ?? [];
      values.push(seconds);
      samples.set(key, values);
    }
  }
  const weighted = discovered
    .map((test) => {
      const direct = timings[test.identity];
      const samples =
        fileSamples.get(`${test.project}${separator}${test.file}`) ??
        projectSamples.get(test.project);
      const measured = Number.isFinite(direct) && direct > 0;
      return {
        ...test,
        seconds: measured ? direct : Math.max(15, samples ? median(samples) : 15),
        estimated: !measured,
      };
    })
    .sort((left, right) => right.seconds - left.seconds || compare(left.identity, right.identity));
  const shards: Shard[] = Array.from({ length: shardCount }, (_, index) => ({
    shard: index + 1,
    seconds: 0,
    tests: [],
  }));
  for (const test of weighted) {
    const target = [...shards].sort(
      (left, right) =>
        left.seconds - right.seconds ||
        left.tests.length - right.tests.length ||
        left.shard - right.shard,
    )[0];
    target.tests.push(test);
    target.seconds += test.seconds;
  }
  for (const shard of shards)
    shard.tests.sort((left, right) => compare(left.identity, right.identity));
  return shards;
}

export function verifySelection(expected: { identity: string }[], actual: { identity: string }[]) {
  const expectedIds = expected.map((test) => test.identity).sort(compare);
  const actualIds = actual.map((test) => test.identity).sort(compare);
  if (JSON.stringify(expectedIds) !== JSON.stringify(actualIds)) {
    throw new Error("Playwright test-list round-trip changed the selected tests");
  }
}

const pixelBaselineFile = "tests/browser/visual.spec.ts";

/** Pixel-baseline tests run only in the nightly visual job, never in PR browser shards. */
export function excludePixelBaselines(discovered: DiscoveredTest[]) {
  return discovered.filter((test) => test.file !== pixelBaselineFile);
}

const visualFiles = new Set([
  pixelBaselineFile,
  "tests/browser/routes.spec.ts",
  "tests/browser/shadcn-controls.spec.ts",
  "tests/browser/work-architecture.spec.ts",
]);

export function partitionNightly(discovered: DiscoveredTest[]) {
  if (new Set(discovered.map((test) => test.identity)).size !== discovered.length)
    throw new Error("Nightly discovery must be unique");
  const visual = discovered.filter((test) => visualFiles.has(test.file));
  const browser = discovered.filter((test) => !visualFiles.has(test.file));
  if (!visual.length || !browser.length)
    throw new Error("Nightly partitions must both be nonempty");
  verifySelection(discovered, [...visual, ...browser]);
  return { visual, browser };
}

export function rejectSerialSource(source: string) {
  if (/\bdescribe\s*\.\s*serial\b/u.test(source) || /\bmode\s*:\s*["']serial["']/u.test(source)) {
    throw new Error("Explicit serial suites need whole-suite scheduling");
  }
}

function main() {
  const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const cli = path.join(repository, "node_modules/@playwright/test/cli.js");
  const discover = (extra: string[] = []) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, "test", "--list", "--reporter=json", ...extra], {
        cwd: repository,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
      }),
    );
  const nightly = process.argv.slice(2).includes("--nightly");
  const everything = parseDiscovery(discover());
  const discovered = nightly ? everything : excludePixelBaselines(everything);
  for (const file of new Set(discovered.map((test) => test.file))) {
    rejectSerialSource(readFileSync(path.join(repository, file), "utf8"));
  }
  const timings = JSON.parse(
    readFileSync(path.join(repository, "tools/browser-ci-timings.json"), "utf8"),
  );
  if (process.argv.slice(2).some((argument) => argument !== "--nightly"))
    throw new Error("Unknown browser planner option");
  const partitions = nightly ? partitionNightly(discovered) : { browser: discovered, visual: [] };
  const shards = planShards(
    partitions.browser,
    timings,
    process.env.BROWSER_LANE === "pr" && !nightly ? PR_LANE_SHARDS : FULL_LANE_SHARDS,
  );
  const destination = path.join(
    repository,
    nightly ? ".artifacts/ci/nightly" : ".artifacts/ci/shards",
  );
  mkdirSync(destination, { recursive: true });
  const verified: DiscoveredTest[] = [];
  for (const shard of shards) {
    if (!shard.tests.length) throw new Error("Every CI shard must select at least one test");
    const list = path.join(destination, `${nightly ? "browser-" : ""}${shard.shard}.txt`);
    writeFileSync(list, `${shard.tests.map((test) => test.selector).join("\n")}\n`);
    const selected = parseDiscovery(discover(["--test-list", list]));
    verifySelection(shard.tests, selected);
    verified.push(...selected);
  }
  if (nightly) {
    const list = path.join(destination, "visual.txt");
    writeFileSync(list, `${partitions.visual.map((test) => test.selector).join("\n")}\n`);
    const selected = parseDiscovery(discover(["--test-list", list]));
    verifySelection(partitions.visual, selected);
    verified.push(...selected);
  }
  verifySelection(discovered, verified);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: repository,
    encoding: "utf8",
  }).trim();
  writeFileSync(
    path.join(destination, "plan.json"),
    `${JSON.stringify({ commit, totalTests: discovered.length, visual: partitions.visual, shards }, null, 2)}\n`,
  );
  console.log(`Verified ${discovered.length} tests in ${shards.length} duration-balanced shards.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
