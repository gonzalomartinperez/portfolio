/**
 * Lists the inline scripts of prerendered pages with their CSP hashes (PF-M4-6, ADR 0011).
 *
 *   npm run build && node tools/csp-inline-scripts.ts [<.next/server/app>]
 *
 * A strict `script-src` that allows inline scripts by hash needs every inline script of a page in
 * the policy. This report measures how many distinct hashes the site would need and how many are
 * shared between pages.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export type InlineKind = "flight-payload" | "theme-bootstrap" | "json-ld" | "other";
export type InlineScript = { hash: string; kind: InlineKind; bytes: number };

const scriptTag = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;

function kindOf(attributes: string, body: string): InlineKind {
  if (/type="application\/ld\+json"/.test(attributes)) return "json-ld";
  if (/^\(?self\.__next_f/.test(body) || body.startsWith("(self.__next_f="))
    return "flight-payload";
  if (body.includes("localStorage")) return "theme-bootstrap";
  return "other";
}

/** Inline scripts of one HTML document (tags with a `src` are external and are skipped). */
export function inlineScripts(html: string): InlineScript[] {
  const found: InlineScript[] = [];
  for (const [, attributes = "", body = ""] of html.matchAll(scriptTag)) {
    if (/\ssrc=/.test(attributes)) continue;
    found.push({
      hash: `sha256-${createHash("sha256").update(body).digest("base64")}`,
      kind: kindOf(attributes, body),
      bytes: Buffer.byteLength(body),
    });
  }
  return found;
}

export type HashReport = {
  pages: number;
  tags: number;
  distinctHashes: number;
  sharedByManyPages: number;
  pageUnique: number;
  pageUniqueBytes: number;
};

/** Distinct hashes across pages, and how many a single page would have to list on its own. */
export function summarize(pages: Map<string, InlineScript[]>): HashReport {
  const byHash = new Map<string, { bytes: number; pages: Set<string> }>();
  let tags = 0;
  for (const [page, scripts] of pages) {
    for (const script of scripts) {
      tags++;
      const entry = byHash.get(script.hash) ?? { bytes: script.bytes, pages: new Set<string>() };
      entry.pages.add(page);
      byHash.set(script.hash, entry);
    }
  }
  const entries = [...byHash.values()];
  const unique = entries.filter((entry) => entry.pages.size === 1);
  return {
    pages: pages.size,
    tags,
    distinctHashes: byHash.size,
    sharedByManyPages: entries.length - unique.length,
    pageUnique: unique.length,
    pageUniqueBytes: unique.reduce((sum, entry) => sum + entry.bytes, 0),
  };
}

export function htmlFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return htmlFiles(full);
    return full.endsWith(".html") ? [full] : [];
  });
}

export function measureDirectory(root: string): ReturnType<typeof summarize> {
  const pages = new Map(
    htmlFiles(root).map((file) => [file, inlineScripts(readFileSync(file, "utf8"))] as const),
  );
  return summarize(pages);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(measureDirectory(process.argv[2] ?? ".next/server/app"), null, 2));
}
