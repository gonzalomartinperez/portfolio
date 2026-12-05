import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test, vi } from "vitest";
import { bucketOf, main, measureBuild } from "../../tools/bundle-attribution.ts";
import { BundleAttributionPlugin } from "../../tools/bundle-attribution-plugin.ts";

let root = "";

function writeBuild(withModules: boolean) {
  const app = path.join(root, ".next", "server", "app");
  mkdirSync(path.join(app, "es"), { recursive: true });
  mkdirSync(path.join(root, ".next", "static", "chunks"), { recursive: true });
  const page = '<script src="/_next/static/chunks/a-1.js" async=""></script>';
  writeFileSync(path.join(app, "index.html"), page);
  writeFileSync(path.join(app, "es", "cv.html"), page);
  writeFileSync(path.join(app, "_not-found.html"), page);
  writeFileSync(path.join(root, ".next", "static", "chunks", "a-1.js"), "a".repeat(5000));
  if (withModules)
    writeFileSync(
      path.join(root, ".next", "bundle-modules.json"),
      JSON.stringify({
        context: root,
        chunks: { "static/chunks/a-1.js": { [`${root}/node_modules/react/i.js`]: 10 } },
      }),
    );
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "bundle-attribution-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

test("bucketOf separates Next.js compiled packages and runtime from user packages", () => {
  const context = "/repo";
  assert.equal(
    bucketOf("/repo/node_modules/next/dist/compiled/react-dom/x.js", context),
    "next/compiled/react-dom",
  );
  assert.equal(bucketOf("/repo/node_modules/next/dist/client/x.js", context), "next/client");
  assert.equal(bucketOf("", context), "(synthetic)");
  assert.equal(bucketOf("/repo/src/shell/a.tsx", context), "src/shell");
});

test("measureBuild reads every prerendered page except underscore files", () => {
  writeBuild(true);
  const reports = measureBuild(root);
  assert.deepEqual(
    reports.map((report) => report.route),
    ["/es/cv", "/"],
  );
  assert.equal(reports[1]?.contributors[0]?.name, "react");
});

test("measureBuild falls back to unattributed bytes without a module map", () => {
  writeBuild(false);
  assert.equal(measureBuild(root)[0]?.contributors[0]?.name, "(unattributed)");
});

test("the CLI prints the table, filters a route and writes JSON and the ratchet", () => {
  writeBuild(true);
  mkdirSync(path.join(root, "ratchets"));
  writeFileSync(
    path.join(root, "ratchets", "bundle.json"),
    JSON.stringify({ measuredKiB: { "/": 999, "/old": 1 } }),
  );
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const jsonFile = path.join(root, "out.json");

  main(["--root", root, "--route", "/", "--json", jsonFile, "--top", "3", "--write-ratchet"]);

  assert.match(String(log.mock.calls[0]?.[0]), /route\s+initial gz KiB/);
  const reports = JSON.parse(readFileSync(jsonFile, "utf8"));
  assert.deepEqual(
    reports.map((report: { route: string }) => report.route),
    ["/"],
  );
  const ratchet = JSON.parse(readFileSync(path.join(root, "ratchets", "bundle.json"), "utf8"));
  // Ceilings only go down and only measured routes are kept.
  assert.deepEqual(Object.keys(ratchet.measuredKiB), ["/"]);
  assert.ok(ratchet.measuredKiB["/"] < 999);
});

test("the webpack plugin writes which modules each emitted chunk contains", () => {
  mkdirSync(path.join(root, ".next"));
  let done: ((value: unknown) => void) | undefined;
  const compiler = {
    context: root,
    hooks: {
      done: {
        tap: (_: string, callback: (value: unknown) => void) => {
          done = callback;
        },
      },
    },
  };
  new BundleAttributionPlugin().apply(
    compiler as unknown as Parameters<BundleAttributionPlugin["apply"]>[0],
  );

  const leaf = (resource: string | null, size: number) => ({
    nameForCondition: () => resource,
    identifier: () => `id:${size}`,
    size: () => size,
  });
  const concatenated = {
    identifier: () => "concatenated",
    size: () => 0,
    modules: [leaf("/repo/src/a.ts?x", 30), leaf(null, 5)],
  };
  const chunk = { files: ["static/chunks/a.js", "static/chunks/a.css"] };
  done?.({
    compilation: {
      chunks: [chunk],
      chunkGraph: { getChunkModulesIterable: () => [concatenated, leaf("/repo/src/a.ts", 12)] },
    },
  });

  const written = JSON.parse(readFileSync(path.join(root, ".next", "bundle-modules.json"), "utf8"));
  assert.equal(written.context, root);
  assert.deepEqual(Object.keys(written.chunks), ["static/chunks/a.js"]);
  assert.deepEqual(written.chunks["static/chunks/a.js"], {
    "/repo/src/a.ts": 42,
    "id:5": 5,
  });
});
