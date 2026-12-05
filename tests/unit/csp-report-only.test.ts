import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import {
  collectPageHashes,
  coverageGaps,
  largestPolicyBytes,
  type RoutesManifest,
  reportOnlyHeader,
  routeOfHtml,
  routeRule,
  scriptPolicy,
  withReportOnlyRules,
} from "../../tools/csp-report-only.ts";

const page = (...bodies: string[]) =>
  `<html><script src="/a.js"></script>${bodies.map((body) => `<script>${body}</script>`).join("")}</html>`;

function appDirectory(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "csp-report-only-"));
  for (const [name, html] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), html);
  }
  return root;
}

const manifest = (): RoutesManifest => ({
  version: 3,
  headers: [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }],
});

test("routeOfHtml maps prerendered files to routes and skips catch-all error pages", () => {
  const root = "/app";
  assert.equal(routeOfHtml(root, "/app/index.html"), "/");
  assert.equal(routeOfHtml(root, "/app/about.html"), "/about");
  assert.equal(routeOfHtml(root, "/app/es/work.html"), "/es/work");
  assert.equal(routeOfHtml(root, "/app/es/index.html"), "/es");
  assert.equal(routeOfHtml(root, "/app/_not-found.html"), undefined);
});

test("scriptPolicy allows same-origin files and lists each hash", () => {
  assert.equal(scriptPolicy(["sha256-a", "sha256-b"]), "script-src 'self' 'sha256-a' 'sha256-b'");
  assert.equal(scriptPolicy([]), "script-src 'self'");
});

test("routeRule anchors the route and never matches build assets", () => {
  const rule = routeRule("/es/work.v1", ["sha256-a"]);
  assert.equal(rule.source, "/es/work.v1");
  const regex = new RegExp(rule.regex ?? "", "i");
  assert.ok(regex.test("/es/work.v1"));
  assert.ok(regex.test("/es/work.v1/"));
  assert.ok(!regex.test("/es/workxv1"));
  assert.ok(!regex.test("/es/work.v1/extra"));
  assert.equal(routeRule("/", []).regex, "^/$");
});

test("pages are hashed per route and the manifest gets one Report-Only rule each", () => {
  const root = appDirectory({
    "index.html": page("one", "one", "two"),
    "about.html": page("three"),
    "_not-found.html": page("four"),
  });
  const { pages, skipped } = collectPageHashes(root);
  assert.deepEqual(skipped, ["_not-found.html"]);
  assert.deepEqual([...pages.keys()].sort(), ["/", "/about"]);
  assert.equal(pages.get("/")?.length, 2);

  const patched = withReportOnlyRules(manifest(), pages);
  assert.equal(patched.headers.length, 3);
  assert.equal(patched.headers[0]?.headers[0]?.key, "X-Frame-Options");
  assert.ok(patched.headers.slice(1).every((rule) => rule.headers[0]?.key === reportOnlyHeader));
  assert.deepEqual(coverageGaps(patched, root), []);
  // Re-running replaces the rules instead of stacking them.
  assert.equal(withReportOnlyRules(patched, pages).headers.length, 3);
  assert.ok(largestPolicyBytes(patched) > "script-src 'self'".length);
});

test("coverageGaps reports a missing rule and an uncovered inline script", () => {
  const root = appDirectory({ "index.html": page("one"), "about.html": page("two") });
  const { pages } = collectPageHashes(root);
  pages.delete("/about");
  pages.set("/", []);
  const gaps = coverageGaps(withReportOnlyRules(manifest(), pages), root);
  expect(gaps).toHaveLength(2);
  expect(gaps.join("\n")).toMatch(/\/about: no Content-Security-Policy-Report-Only rule/);
  expect(gaps.join("\n")).toMatch(/\/: sha256-.* is not in the policy/);
});

test("largestPolicyBytes is zero without Report-Only rules", () => {
  assert.equal(largestPolicyBytes(manifest()), 0);
});
