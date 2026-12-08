import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { test } from "vitest";
import {
  attributeChunk,
  type BundleRatchet,
  bucketOf,
  checkRatchet,
  formatTable,
  initialScripts,
  kib,
  routeFromHtml,
  summarizeRoute,
} from "../../tools/bundle-attribution.ts";

const html = `<script src="/_next/static/chunks/a-1.js" async=""></script>
<script src="/_next/static/chunks/polyfills-2.js" noModule=""></script>
<script src="/_next/static/chunks/a-1.js" async=""></script>
<script src="https://example.com/x.js"></script><script>inline()</script>
<script src="/_next/static/chunks/b-3.js?dpl=1" id="_R_" async=""></script>`;

test("initialScripts lists unique module scripts and skips noModule, inline and external", () => {
  assert.deepEqual(initialScripts(html), [
    "/_next/static/chunks/a-1.js",
    "/_next/static/chunks/b-3.js",
  ]);
});

test("routeFromHtml maps prerendered files to routes", () => {
  assert.equal(routeFromHtml("index.html"), "/");
  assert.equal(routeFromHtml("work.html"), "/work");
  assert.equal(routeFromHtml("es/about.html"), "/es/about");
});

test("bucketOf names packages and source folders", () => {
  const context = "/repo";
  assert.equal(bucketOf("/repo/node_modules/gsap/dist/gsap.js", context), "gsap");
  assert.equal(
    bucketOf("/repo/node_modules/@radix-ui/react-dialog/x.js", context),
    "@radix-ui/react-dialog",
  );
  assert.equal(bucketOf("/repo/node_modules/a/node_modules/b/i.js", context), "b");
  assert.equal(bucketOf("/repo/src/features/hero/ui/a.tsx", context), "src/features/hero");
  assert.equal(bucketOf("/repo/content/technologies.ts", context), "content/technologies.ts");
  assert.equal(bucketOf("webpack/runtime", context), "(webpack runtime)");
});

test("attributeChunk splits gzip bytes in proportion to source size and keeps the total", () => {
  const buckets = attributeChunk(
    100,
    {
      "/repo/node_modules/gsap/a.js": 300,
      "/repo/node_modules/gsap/b.js": 100,
      "/repo/src/shell/x.ts": 100,
    },
    "/repo",
  );
  assert.equal(buckets.get("gsap"), 80);
  assert.equal(buckets.get("src/shell"), 20);
  assert.equal(attributeChunk(50, undefined, "/repo").get("(unattributed)"), 50);
});

test("summarizeRoute sums gzip bytes of the loaded scripts and ranks contributors", () => {
  const a = Buffer.from("a".repeat(4000));
  const b = Buffer.from("b".repeat(2000));
  const report = summarizeRoute("/x", html, (url) => (url.endsWith("a-1.js") ? a : b), {
    context: "/repo",
    chunks: { "static/chunks/a-1.js": { "/repo/node_modules/react/i.js": 1 } },
  });
  assert.equal(report.initialGzipBytes, gzipSync(a).length + gzipSync(b).length);
  assert.equal(report.contributors[0]?.name, "react");
  assert.match(formatTable([report]), /\/x\s+0\.\d/);
  assert.equal(kib(2048), 2);
});

const route = (name: string, kb: number) => ({
  route: name,
  scripts: [],
  initialGzipBytes: kb * 1024,
  contributors: [],
});

test("checkRatchet fails growth and unrecorded routes, and reports targets in warn mode", () => {
  const ratchet: BundleRatchet = {
    mode: "warn",
    targetsKiB: { reading: 90, home: 110 },
    homeRoutes: ["/"],
    slackKiB: 1,
    measuredKiB: { "/": 150, "/cv": 140 },
  };
  const ok = checkRatchet([route("/", 150.5), route("/cv", 139)], ratchet);
  assert.deepEqual(ok.failures, []);
  assert.equal(ok.aboveTarget.length, 2);
  const bad = checkRatchet([route("/cv", 142), route("/new", 10)], ratchet);
  assert.equal(bad.failures.length, 2);
  const enforced = checkRatchet([route("/cv", 139)], { ...ratchet, mode: "enforce" });
  assert.match(enforced.failures.join(), /target 90/);

  const advisory = checkRatchet([route("/cv", 139)], {
    ...ratchet,
    mode: "enforce",
    targetsMode: "advisory",
  });
  assert.deepEqual(advisory.failures, []);
  assert.equal(advisory.aboveTarget.length, 1);
});

test("advisory targets never fail a route, but an exceeded ceiling still does", () => {
  const ratchet: BundleRatchet = {
    mode: "enforce",
    targetsMode: "advisory",
    targetsKiB: { reading: 90, home: 110 },
    homeRoutes: ["/"],
    slackKiB: 1,
    measuredKiB: { "/": 150, "/cv": 140 },
  };
  const within = checkRatchet([route("/", 151), route("/cv", 140)], ratchet);
  assert.deepEqual(within.failures, []);
  assert.equal(within.aboveTarget.length, 2);
  const over = checkRatchet([route("/", 151.1), route("/cv", 140)], ratchet);
  assert.equal(over.failures.length, 1);
  assert.match(over.failures[0] ?? "", /above its ceiling 150 KiB/);
  const unrecorded = checkRatchet([route("/new", 10)], ratchet);
  assert.match(unrecorded.failures.join(), /no recorded ceiling/);
});
