/**
 * Emits a strict `script-src` as `Content-Security-Policy-Report-Only` (PF-M4-6b, ADR 0011).
 *
 *   node tools/csp-report-only.ts [--check | --soft] [<.next>]
 *
 * `next.config.mjs` headers are evaluated before prerendering, so per-page script hashes cannot
 * be known there. After `next build` this tool reads every prerendered page, hashes its inline
 * scripts and appends one header rule per route to `.next/routes-manifest.json`, the file
 * `next start` loads its header rules from. Report-Only: browsers report violations in the
 *  * console and nothing is blocked. `--check` verifies the manifest without writing it (hard
 * failure, for tests and CI). `--soft` is what `npm run build` uses: a Report-Only helper must
 * never break a production deploy, so any error prints a warning and leaves the manifest as it
 * was.
 *
 * Invariant: hashes describe the prerendered files. If a route is ever rendered per request
 * (ISR, dynamic rendering), its inline scripts change after this step and its rule goes stale.
 */
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { htmlFiles, inlineScripts } from "./csp-inline-scripts.ts";

export const reportOnlyHeader = "Content-Security-Policy-Report-Only";

/** The routes-manifest layout this tool understands; a Next.js upgrade that changes it must fail. */
export const supportedManifestVersion = 3;

export type HeaderRule = {
  source: string;
  headers: Array<{ key: string; value: string }>;
  [key: string]: unknown;
};
export type RoutesManifest = { headers: HeaderRule[]; [key: string]: unknown };
/** Route path (`/`, `/es/work`) to the sorted distinct hashes of its inline scripts. */
export type PageHashes = Map<string, string[]>;

/** Route served by a prerendered file, or undefined for files no route-specific rule can match. */
export function routeOfHtml(appDirectory: string, file: string): string | undefined {
  const relative = path.relative(appDirectory, file).split(path.sep).join("/");
  const route = `/${relative.replace(/\.html$/, "").replace(/(^|\/)index$/, "")}`;
  // `_not-found` and `_global-error` answer arbitrary URLs, so no route pattern can name them.
  return route.split("/").some((part) => part.startsWith("_")) ? undefined : route;
}

export function collectPageHashes(appDirectory: string): {
  pages: PageHashes;
  skipped: string[];
} {
  const pages: PageHashes = new Map();
  const skipped: string[] = [];
  for (const file of htmlFiles(appDirectory)) {
    const route = routeOfHtml(appDirectory, file);
    if (!route) {
      skipped.push(path.relative(appDirectory, file));
      continue;
    }
    // `about.html` and `about/index.html` map to one route: the policy is the union of both.
    const hashes = new Set(pages.get(route));
    for (const { hash } of inlineScripts(readFileSync(file, "utf8"))) hashes.add(hash);
    pages.set(route, [...hashes].sort());
  }
  return { pages, skipped };
}

/** Strict policy: same-origin script files plus exactly the inline scripts the page ships. */
export function scriptPolicy(hashes: string[]): string {
  return `script-src 'self' ${hashes.map((hash) => `'${hash}'`).join(" ")}`.trimEnd();
}

/**
 * `next start` rebuilds each rule's regex from `source` with path-to-regexp, so special
 * characters in a route must be escaped there. Routes are plain paths today; this keeps an odd
 * file name from throwing at server start or matching more than its own route.
 */
export const escapeSource = (route: string) => route.replace(/[:()*+?{}[\]\\]/g, "\\$&");

export function routeRule(route: string, hashes: string[]): HeaderRule {
  return {
    source: escapeSource(route),
    headers: [{ key: reportOnlyHeader, value: scriptPolicy(hashes) }],
  };
}

/** Rules this tool generated: the Report-Only header with a policy starting `script-src 'self'`. */
const isReportOnlyRule = (rule: HeaderRule) =>
  rule.headers.some(
    ({ key, value }) => key === reportOnlyHeader && value.startsWith("script-src 'self'"),
  );

export function assertManifestShape(manifest: RoutesManifest): void {
  if (manifest.version !== supportedManifestVersion || !Array.isArray(manifest.headers))
    throw new Error(
      `unsupported routes-manifest (version ${String(manifest.version)}, expected ${supportedManifestVersion} with a headers array)`,
    );
}

/** The manifest with the per-route Report-Only rules (re)generated; other rules are untouched. */
export function withReportOnlyRules(manifest: RoutesManifest, pages: PageHashes): RoutesManifest {
  const rules = [...pages].map(([route, hashes]) => routeRule(route, hashes));
  return {
    ...manifest,
    headers: [...manifest.headers.filter((r) => !isReportOnlyRule(r)), ...rules],
  };
}

/** Pages with an inline script whose hash is not in the Report-Only rule of its route. */
export function coverageGaps(manifest: RoutesManifest, appDirectory: string): string[] {
  const rules = new Map(
    manifest.headers.filter(isReportOnlyRule).map((rule) => [rule.source, rule] as const),
  );
  const gaps: string[] = [];
  for (const file of htmlFiles(appDirectory)) {
    const route = routeOfHtml(appDirectory, file);
    if (!route) continue;
    const policy = rules
      .get(escapeSource(route))
      ?.headers.find(({ key }) => key === reportOnlyHeader)?.value;
    if (policy === undefined) {
      gaps.push(`${route}: no ${reportOnlyHeader} rule`);
      continue;
    }
    for (const { hash } of inlineScripts(readFileSync(file, "utf8")))
      if (!policy.includes(`'${hash}'`)) gaps.push(`${route}: ${hash} is not in the policy`);
  }
  return gaps;
}

export function largestPolicyBytes(manifest: RoutesManifest): number {
  const sizes = manifest.headers
    .filter(isReportOnlyRule)
    .flatMap((rule) => rule.headers.map(({ value }) => Buffer.byteLength(value)));
  return Math.max(0, ...sizes);
}

function apply(buildDirectory: string, check: boolean): number {
  const appDirectory = path.join(buildDirectory, "server", "app");
  const manifestFile = path.join(buildDirectory, "routes-manifest.json");
  let manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as RoutesManifest;
  assertManifestShape(manifest);
  if (!check) {
    const { pages, skipped } = collectPageHashes(appDirectory);
    manifest = withReportOnlyRules(manifest, pages);
    // Write beside the manifest and rename, so a crash never leaves a half-written file.
    const temporary = `${manifestFile}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`);
    renameSync(temporary, manifestFile);
    console.log(`csp-report-only: ${pages.size} routes, skipped ${skipped.join(", ") || "none"}`);
  }
  const gaps = coverageGaps(manifest, appDirectory);
  for (const gap of gaps) console.error(`csp-report-only: ${gap}`);
  console.log(`csp-report-only: largest policy ${largestPolicyBytes(manifest)} bytes`);
  return gaps.length === 0 ? 0 : 1;
}

export function run(argv: string[]): number {
  const buildDirectory = argv.find((arg) => !arg.startsWith("--")) ?? ".next";
  if (!argv.includes("--soft")) return apply(buildDirectory, argv.includes("--check"));
  try {
    apply(buildDirectory, false);
    return 0;
  } catch (error) {
    console.warn(`csp-report-only: skipped, no Report-Only policy emitted (${String(error)})`);
    return 0;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = run(process.argv.slice(2));
