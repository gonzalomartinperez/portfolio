import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "vitest";

type BiomeReport = {
  summary: { warnings: number; infos: number };
};

const ratchet = JSON.parse(
  readFileSync(new URL("../../ratchets/static.json", import.meta.url), "utf8"),
) as {
  biomeWarnings: number;
  biomeInfos: number;
  mjsFiles: number;
  guardViolations: number;
  importCycles: number;
  knipFindings: number;
};

test("Biome warnings and infos stay within the static ratchet", () => {
  const report = execFileSync("npx", ["biome", "check", ".", "--reporter=json"], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 10 * 1024 * 1024,
  });
  const { summary } = JSON.parse(report) as BiomeReport;

  assert.ok(
    summary.warnings <= ratchet.biomeWarnings,
    `Biome warnings ${summary.warnings} exceed ${ratchet.biomeWarnings}`,
  );
  assert.ok(
    summary.infos <= ratchet.biomeInfos,
    `Biome infos ${summary.infos} exceed ${ratchet.biomeInfos}`,
  );
});

test("tracked .mjs files stay within the static ratchet", () => {
  const files = execFileSync("git", ["ls-files", "*.mjs"], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  assert.ok(
    files.length <= ratchet.mjsFiles,
    `.mjs files ${files.length} exceed ${ratchet.mjsFiles}: ${files.join(", ")}`,
  );
});

test("architecture guard, import cycles and knip findings keep an empty baseline", () => {
  assert.deepEqual(
    [ratchet.guardViolations, ratchet.importCycles, ratchet.knipFindings],
    [0, 0, 0],
  );
});
