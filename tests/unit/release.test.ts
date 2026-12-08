import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { parseDocument } from "yaml";

const root = new URL("../../", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), "utf8");
const version = read("VERSION").trim();

test("VERSION is a plain X.Y.Z that matches the package manifest", () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read("package.json")).version, version);
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
});

test("CHANGELOG has an Unreleased section and a non-empty section for VERSION", () => {
  const changelog = read("CHANGELOG.md");
  assert.match(changelog, /^## \[Unreleased\]/m);
  const escaped = version.replaceAll(".", "\\.");
  const section = new RegExp(
    `^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}\\n(.*?)(?=^## \\[|^\\[[^\\]]+\\]: |$(?![\\s\\S]))`,
    "ms",
  ).exec(changelog);
  assert.ok(section, `CHANGELOG.md has no dated section for ${version}`);
  assert.ok(section[1]?.trim(), `CHANGELOG.md section for ${version} is empty`);
});

type Step = { uses?: string; run?: string; with?: Record<string, string> };
type Job = { needs?: string; permissions?: Record<string, string>; steps: Step[] };

const releaseWorkflow = parseDocument(read(".github/workflows/release.yml"), {
  uniqueKeys: true,
}).toJS() as { permissions: unknown; jobs: Record<string, Job> };

test("release workflow pins every action by full SHA and starts with no permissions", () => {
  assert.deepEqual(releaseWorkflow.permissions, {});
  for (const [id, job] of Object.entries(releaseWorkflow.jobs))
    for (const step of job.steps)
      if (step.uses) assert.match(step.uses, /^[^@\s]+@[a-f\d]{40}$/, `${id}: ${step.uses}`);
  assert.match(releaseWorkflow.jobs.sbom?.steps[0]?.uses ?? "", /^step-security\/harden-runner@/);
  assert.match(
    releaseWorkflow.jobs.release?.steps[0]?.uses ?? "",
    /^step-security\/harden-runner@/,
  );
});

test("only the SBOM job can mint attestations and it cannot write contents", () => {
  const { sbom, release } = releaseWorkflow.jobs;
  assert.deepEqual(sbom?.permissions, {
    contents: "read",
    "id-token": "write",
    attestations: "write",
  });
  assert.deepEqual(release?.permissions, { contents: "write" });
  assert.equal(release?.needs, "sbom");
});

test("the SBOM is generated from the lockfile, attested and attached to the release", () => {
  const { sbom, release } = releaseWorkflow.jobs;
  const generate = sbom?.steps.find((step) => step.run?.includes("npm sbom"));
  assert.match(generate?.run ?? "", /--sbom-format cyclonedx --package-lock-only/);
  const attest = sbom?.steps.find((step) =>
    step.uses?.startsWith("actions/attest-build-provenance@"),
  );
  assert.equal(attest?.with?.["subject-path"], "sbom/portfolio-sbom.cdx.json");
  assert.ok(sbom?.steps.some((step) => step.uses?.startsWith("actions/upload-artifact@")));
  assert.ok(release?.steps.some((step) => step.uses?.startsWith("actions/download-artifact@")));
  const create = release?.steps.find((step) => step.run?.includes("gh release create"));
  assert.match(create?.run ?? "", /portfolio-sbom\.cdx\.json/);
});
