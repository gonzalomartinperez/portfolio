import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ingest } from "./ci-build-provenance.ts";

/**
 * Strings that must never ship in client-reachable build output (guard G7). Gitleaks covers
 * generic secret entropy; these rules add repository-specific names and shapes it cannot know:
 * server-only environment variables, provider key prefixes, private hosts and source map links.
 * Rule ids are reported, never the matched text.
 */
export const forbiddenRules = Object.freeze([
  { id: "server-only-env-name", pattern: /\b(?:GITHUB_TOKEN|GITLEAKS_BIN|GITHUB_EVENT_PATH)\b/ },
  { id: "provider-key-openai", pattern: /(?<![\w-])sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/ },
  { id: "provider-key-aws", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  {
    id: "provider-key-github",
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/,
  },
  { id: "provider-key-google", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: "provider-key-slack", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { id: "private-key-block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    id: "analytics-write-key",
    // Also matches JSON-escaped forms (\"writeKey\":\"...\") found in RSC and hydration payloads.
    pattern:
      /\b(?:write[_-]?key|ingest[_-]?token)(?:\\*["'])?\s*[:=]\s*\\*["'][A-Za-z0-9_-]{16,}\\*["']/i,
  },
  {
    id: "internal-host",
    pattern: /https?:\/\/(?:[a-z0-9-]+\.)*(?:internal|corp|lan|local)(?::\d+)?(?:\/|["'`\s])/i,
  },
  {
    id: "loopback-origin",
    pattern: /https?:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])(?::\d+)/,
    allow: [ingest],
  },
  { id: "source-map-link", pattern: /\/\/[#@]\s*sourceMappingURL=/ },
]);

const textFile = /\.(?:js|mjs|css|html|json|txt|rsc|xml|svg|webmanifest)$/;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const allowedToken = (value: string) =>
  new RegExp(`(?<![\\w./:%@-])${escapeRegExp(value)}(?=$|[\\s"'\`<>\\\\),;\\]}])`, "g");

function* walk(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

/** Returns `{ file, rule }` findings for every forbidden string in the given text files. */
export function findForbiddenStrings(directories: string[], { root = process.cwd() } = {}) {
  const findings: { file: string; rule: string }[] = [];
  let fileCount = 0;
  for (const directory of directories) {
    let files: string[];
    try {
      files = [...walk(directory)];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    for (const file of files) {
      if (!textFile.test(file)) continue;
      fileCount++;
      const source = readFileSync(file, "utf8");
      for (const { id, pattern, allow = [] } of forbiddenRules) {
        // Only complete URL tokens equal to a reviewed string (the synthetic CI analytics
        // endpoint) are skipped: a suffix, query string or longer host still matches.
        const subject = allow.reduce(
          (text, value) => text.replace(allowedToken(value), ""),
          source,
        );
        if (pattern.test(subject)) findings.push({ file: path.relative(root, file), rule: id });
      }
    }
  }
  return { findings, fileCount };
}

/** Client-reachable output: shipped static assets and the prerendered HTML and flight payloads. */
export function clientOutputDirectories(root: string) {
  return [path.join(root, ".next", "static"), path.join(root, ".next", "server", "app")];
}
