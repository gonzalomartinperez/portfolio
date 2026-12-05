/**
 * Emits a strict `script-src` as `Content-Security-Policy-Report-Only` (PF-M4-6b, ADR 0011).
 *
 *   node tools/csp-report-only.ts [--check] [<.next>]
 *
 * `next.config.mjs` headers are evaluated before prerendering, so per-page script hashes cannot
 * be known there. After `next build` this tool reads every prerendered page, hashes its inline
 * scripts and appends one header rule per route to `.next/routes-manifest.json`, the file
 * `next start` loads its header rules from. Report-Only: browsers report violations in the
 * console and nothing is blocked. `--check` verifies the manifest without writing it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { htmlFiles, inlineScripts } from "./csp-inline-scripts.ts";

export const reportOnlyHeader = "Content-Security-Policy-Report-Only";

export type HeaderRule = {
  source: string;
  headers: Array<{ key: string; value: string }>;
  regex?: string;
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
    const hashes = [...new Set(inlineScripts(readFileSync(file, "utf8")).map((s) => s.hash))];
    pages.set(route, hashes.sort());
  }
  return { pages, skipped };
}

/** Strict policy: same-origin script files plus exactly the inline scripts the page ships. */
export function scriptPolicy(hashes: string[]): string {
  return `script-src 'self' ${hashes.map((hash) => `'${hash}'`).join(" ")}`.trimEnd();
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function routeRule(route: string, hashes: string[]): HeaderRule {
  return {
    source: route,
    regex: route === "/" ? "^/$" : `^(?!/_next)${escapeRegex(route)}(?:/)?$`,
    headers: [{ key: reportOnlyHeader, value: scriptPolicy(hashes) }],
  };
}

const isReportOnlyRule = (rule: HeaderRule) =>
  rule.headers.some(({ key }) => key === reportOnlyHeader);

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
    const policy = rules.get(route)?.headers.find(({ key }) => key === reportOnlyHeader)?.value;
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

export function run(argv: string[]): number {
  const check = argv.includes("--check");
  const buildDirectory = argv.find((arg) => !arg.startsWith("--")) ?? ".next";
  const appDirectory = path.join(buildDirectory, "server", "app");
  const manifestFile = path.join(buildDirectory, "routes-manifest.json");
  let manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as RoutesManifest;
  if (!check) {
    const { pages, skipped } = collectPageHashes(appDirectory);
    manifest = withReportOnlyRules(manifest, pages);
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`csp-report-only: ${pages.size} routes, skipped ${skipped.join(", ") || "none"}`);
  }
  const gaps = coverageGaps(manifest, appDirectory);
  for (const gap of gaps) console.error(`csp-report-only: ${gap}`);
  console.log(`csp-report-only: largest policy ${largestPolicyBytes(manifest)} bytes`);
  return gaps.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = run(process.argv.slice(2));
