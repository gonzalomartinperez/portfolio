/**
 * Initial JavaScript per route, attributed to packages and source folders (PF-M3-1).
 *
 *   BUNDLE_ATTRIBUTION=1 npm run build      # also writes .next/bundle-modules.json
 *   node tools/bundle-attribution.ts [--json <file>] [--top <n>] [--route <path>] [--root <dir>] [--write-ratchet]
 *
 * "Initial JS" is the gzip size of every `<script src>` a prerendered page loads, excluding
 * `noModule` polyfills that modern browsers skip. Attribution splits each chunk's gzip bytes across
 * its source modules in proportion to their pre-minification size, so it ranks contributors; it is
 * not an exact per-module compressed size. After --write-ratchet run `npx biome format --write ratchets/bundle.json`. Without `.next/bundle-modules.json` only totals are shown.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export interface ChunkModules {
  context: string;
  chunks: Record<string, Record<string, number>>;
}

export interface RouteReport {
  route: string;
  scripts: { file: string; gzipBytes: number }[];
  initialGzipBytes: number;
  /** Attributed gzip bytes by package or source folder, largest first. */
  contributors: { name: string; gzipBytes: number }[];
}

const KIB = 1024;
export const kib = (bytes: number) => Math.round((bytes / KIB) * 10) / 10;

/** Script URLs a browser executes for the page: `<script src>` except `noModule` fallbacks. */
export function initialScripts(html: string): string[] {
  const scripts = new Set<string>();
  for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) {
    const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
    if (!src || /\snoModule\b/i.test(tag) || !src.startsWith("/_next/static/")) continue;
    scripts.add(src.split("?")[0] ?? src);
  }
  return [...scripts];
}

/** `index.html` -> `/`, `es/about.html` -> `/es/about`. */
export function routeFromHtml(relative: string): string {
  const route = `/${relative.replace(/\\/g, "/").replace(/\.html$/, "")}`;
  return route.replace(/\/index$/, "") || "/";
}

/** Package name for a node_modules path, or the owning source folder for repository files. */
export function bucketOf(resource: string, context: string): string {
  const normalized = resource.replace(/\\/g, "/");
  const packages = normalized.split("node_modules/");
  if (packages.length > 1) {
    const [first, second, third, fourth] = (packages.at(-1) ?? "").split("/");
    // Next.js bundles React and its own client runtime: split them so the framework cost is visible.
    if (first === "next" && second === "dist")
      return third === "compiled" ? `next/compiled/${fourth}` : `next/${third}`;
    return first?.startsWith("@") ? `${first}/${second}` : (first ?? normalized);
  }
  if (!normalized) return "(synthetic)";
  const relative = path.posix.relative(context.replace(/\\/g, "/"), normalized);
  if (relative.startsWith("..")) return "(webpack runtime)";
  const parts = relative.split("/");
  if (parts[0] === "src" && ["features", "shared"].includes(parts[1] ?? ""))
    return parts.slice(0, 3).join("/");
  if (parts[0] === "content" || parts[0] === "config") return parts.slice(0, 2).join("/");
  return parts.slice(0, 2).join("/");
}

/** Split one chunk's gzip bytes over its buckets in proportion to source size. */
export function attributeChunk(
  gzipBytes: number,
  modules: Record<string, number> | undefined,
  context: string,
): Map<string, number> {
  const buckets = new Map<string, number>();
  const total = Object.values(modules ?? {}).reduce((sum, size) => sum + size, 0);
  if (!modules || total <= 0) return buckets.set("(unattributed)", gzipBytes);
  for (const [resource, size] of Object.entries(modules)) {
    const bucket = bucketOf(resource, context);
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + (gzipBytes * size) / total);
  }
  return buckets;
}

export function summarizeRoute(
  route: string,
  html: string,
  readChunk: (url: string) => Buffer,
  modules?: ChunkModules,
): RouteReport {
  const totals = new Map<string, number>();
  const scripts = initialScripts(html).map((url) => {
    const gzipBytes = gzipSync(readChunk(url)).length;
    const key = url.replace("/_next/", "");
    for (const [name, bytes] of attributeChunk(
      gzipBytes,
      modules?.chunks[key],
      modules?.context ?? "",
    ))
      totals.set(name, (totals.get(name) ?? 0) + bytes);
    return { file: key, gzipBytes };
  });
  return {
    route,
    scripts,
    initialGzipBytes: scripts.reduce((sum, script) => sum + script.gzipBytes, 0),
    contributors: [...totals]
      .map(([name, gzipBytes]) => ({ name, gzipBytes: Math.round(gzipBytes) }))
      .sort((a, b) => b.gzipBytes - a.gzipBytes),
  };
}

export interface BundleRatchet {
  mode: "warn" | "enforce";
  /** `advisory`: targets are reported but never fail, even in enforce mode (ADR 0017 amendment). */
  targetsMode?: "advisory";
  targetsKiB: { reading: number; home: number };
  homeRoutes: string[];
  slackKiB: number;
  measuredKiB: Record<string, number>;
}

/**
 * Compare measured routes with the ratchet. `failures` are regressions (a route above its recorded
 * ceiling plus slack, or a route without a recorded ceiling); `aboveTarget` lists routes still over
 * their goal, which fail only in enforce mode unless `targetsMode` is advisory. Ceilings fail in every mode.
 */
export function checkRatchet(reports: RouteReport[], ratchet: BundleRatchet) {
  const failures: string[] = [];
  const aboveTarget: string[] = [];
  for (const report of reports) {
    const size = kib(report.initialGzipBytes);
    const ceiling = ratchet.measuredKiB[report.route];
    if (ceiling === undefined)
      failures.push(`${report.route} has no recorded ceiling (${size} KiB); run --write-ratchet`);
    else if (size > ceiling + ratchet.slackKiB)
      failures.push(`${report.route} is ${size} KiB, above its ceiling ${ceiling} KiB`);
    const target = ratchet.homeRoutes.includes(report.route)
      ? ratchet.targetsKiB.home
      : ratchet.targetsKiB.reading;
    if (size > target) aboveTarget.push(`${report.route} ${size} KiB > target ${target} KiB`);
  }
  if (ratchet.mode === "enforce" && ratchet.targetsMode !== "advisory")
    failures.push(...aboveTarget);
  return { failures, aboveTarget };
}

export function formatTable(reports: RouteReport[], top = 8): string {
  const lines = ["route                         initial gz KiB"];
  for (const report of reports)
    lines.push(`${report.route.padEnd(30)}${kib(report.initialGzipBytes).toFixed(1)}`);
  const shared = new Map<string, number>();
  for (const report of reports)
    for (const { name, gzipBytes } of report.contributors)
      shared.set(name, Math.max(shared.get(name) ?? 0, gzipBytes));
  lines.push("", `top contributors (largest per-route share, gz KiB)`);
  for (const [name, bytes] of [...shared].sort((a, b) => b[1] - a[1]).slice(0, top))
    lines.push(`${name.padEnd(46)}${kib(bytes).toFixed(1)}`);
  return lines.join("\n");
}

function htmlFiles(directory: string, base = directory, found: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) htmlFiles(full, base, found);
    else if (entry.name.endsWith(".html")) found.push(path.relative(base, full));
  }
  return found;
}

/** Measure every prerendered page of a finished build under `root`. */
export function measureBuild(root: string): RouteReport[] {
  const next = path.join(root, ".next");
  let modules: ChunkModules | undefined;
  try {
    modules = JSON.parse(readFileSync(path.join(next, "bundle-modules.json"), "utf8"));
  } catch {
    modules = undefined;
  }
  const app = path.join(next, "server", "app");
  return htmlFiles(app)
    .filter((file) => !path.basename(file).startsWith("_"))
    .sort()
    .map((file) =>
      summarizeRoute(
        routeFromHtml(file),
        readFileSync(path.join(app, file), "utf8"),
        (url) => readFileSync(path.join(next, url.replace("/_next/", ""))),
        modules,
      ),
    );
}

export function main(argv: string[]) {
  const option = (name: string) => {
    const at = argv.indexOf(name);
    return at < 0 ? undefined : argv[at + 1];
  };
  const root = path.resolve(option("--root") ?? fileURLToPath(new URL("../", import.meta.url)));
  let reports = measureBuild(root);
  const only = argv.includes("--route") ? option("--route") : undefined;
  if (only) reports = reports.filter((report) => report.route === only);
  if (argv.includes("--json"))
    writeFileSync(option("--json") ?? "", `${JSON.stringify(reports, null, 2)}\n`);
  console.log(formatTable(reports, Number(option("--top")) || 12));
  if (argv.includes("--write-ratchet")) {
    const file = path.join(root, "ratchets", "bundle.json");
    const ratchet = JSON.parse(readFileSync(file, "utf8"));
    // A ceiling can only go down: never raise a recorded value.
    const previous: Record<string, number> = ratchet.measuredKiB ?? {};
    ratchet.measuredKiB = Object.fromEntries(
      reports.map((report) => [
        report.route,
        Math.min(kib(report.initialGzipBytes), previous[report.route] ?? Number.POSITIVE_INFINITY),
      ]),
    );
    writeFileSync(file, `${JSON.stringify(ratchet, null, 2)}\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
