import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import { auditArchitecture, readArchitectureSources } from "../../tools/architecture.ts";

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
};

// Stryker runs the suite inside an instrumented sandbox where Biome rightly rejects the mutated
// sources, so the Biome subprocess check runs only in the normal unit and CI lanes.
const underStryker = process.env.STRYKER_MUTATOR_WORKER !== undefined;

test.skipIf(underStryker)("Biome warnings and infos stay within the static ratchet", () => {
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

test("architecture guard violations stay within the static ratchet", () => {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const violations = auditArchitecture(readArchitectureSources(root));
  assert.ok(
    violations.length <= ratchet.guardViolations,
    `guard violations ${violations.length} exceed ${ratchet.guardViolations}: ${violations.join("; ")}`,
  );
});
