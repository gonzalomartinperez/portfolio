import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished, test } from "vitest";
import { ingest } from "../../tools/ci-build-provenance.mjs";
import {
  clientOutputDirectories,
  findForbiddenStrings,
  forbiddenRules,
} from "../../tools/forbidden-strings.mjs";

// Each probe is assembled at run time so this file never contains a key-shaped literal.
const probes = {
  "server-only-env-name": ["GITHUB", "TOKEN"].join("_"),
  "provider-key-openai": `sk-${"a1B2".repeat(8)}`,
  "provider-key-aws": `AKIA${"A1B2".repeat(4)}`,
  "provider-key-github": `ghp_${"a1B2".repeat(9)}`,
  "provider-key-google": `AIza${"a1B2".repeat(8)}_-_`,
  "provider-key-slack": `xoxb-${"1234567890".repeat(2)}`,
  "private-key-block": ["-----BEGIN", "RSA PRIVATE KEY-----"].join(" "),
  "analytics-write-key": `writeKey: "${"abcd1234".repeat(3)}"`,
  "internal-host": 'fetch("http://metrics.internal/v1")',
  "loopback-origin": 'const u="http://127.0.0.1:3160/api"',
  "source-map-link": ["//#", "sourceMappingURL=app.js.map"].join(" "),
};

function fixture(files: Record<string, string>) {
  const root = mkdtempSync(path.join(tmpdir(), "portfolio-forbidden-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  return root;
}

test("every rule has a probe and each probe is detected by its rule", () => {
  assert.deepEqual(Object.keys(probes).sort(), forbiddenRules.map(({ id }) => id).sort());
  for (const [rule, probe] of Object.entries(probes)) {
    const root = fixture({
      ".next/static/chunks/app.js": `var x=${JSON.stringify("pad")};${probe}`,
    });
    const { findings } = findForbiddenStrings(clientOutputDirectories(root), { root });
    assert.ok(
      findings.some((finding) => finding.rule === rule),
      `${rule} not detected`,
    );
  }
});

test("clean client output passes and prerendered HTML is covered", () => {
  const clean = fixture({
    ".next/static/chunks/app.js": "console.log('hello')",
    ".next/server/app/index.html": "<html></html>",
  });
  const result = findForbiddenStrings(clientOutputDirectories(clean), { root: clean });
  assert.deepEqual(result, { findings: [], fileCount: 2 });
  const leaky = fixture({ ".next/server/app/index.html": probes["provider-key-aws"] });
  const { findings } = findForbiddenStrings(clientOutputDirectories(leaky), { root: leaky });
  assert.deepEqual(findings, [{ file: ".next/server/app/index.html", rule: "provider-key-aws" }]);
});

test("a missing output directory is skipped, not an error", () => {
  const root = fixture({});
  assert.deepEqual(findForbiddenStrings(clientOutputDirectories(root), { root }), {
    findings: [],
    fileCount: 0,
  });
});

test("only the exact reviewed CI analytics endpoint is allowed, in HTML and flight payloads", () => {
  const html = `<html><script>self.__next_f.push([1,"{\\"endpoint\\":\\"${ingest}\\"}"])</script></html>`;
  const allowed = fixture({ ".next/server/app/index.html": html });
  assert.deepEqual(
    findForbiddenStrings(clientOutputDirectories(allowed), { root: allowed }).findings,
    [],
  );
  for (const other of [
    "https://127.0.0.1:3160/api/v1/analytics/other",
    "https://127.0.0.1:3161/api/v1/analytics/events",
    "http://localhost:3160/",
  ]) {
    const root = fixture({ ".next/server/app/index.html": `<p>${other}</p>` });
    const { findings } = findForbiddenStrings(clientOutputDirectories(root), { root });
    assert.ok(
      findings.some(({ rule }) => rule === "loopback-origin"),
      other,
    );
  }
});

test("the openai key rule needs a standalone prefix", () => {
  const root = fixture({ ".next/static/a.js": `var s="task-${"a1B2".repeat(8)}"` });
  assert.deepEqual(findForbiddenStrings(clientOutputDirectories(root), { root }).findings, []);
});

test("negative cases: ordinary bundle text matches no rule", () => {
  const root = fixture({
    ".next/static/a.js": 'const a="https://example.com/x",b="localhost",c="ANALYTICS_INGEST_URL"',
  });
  assert.deepEqual(findForbiddenStrings(clientOutputDirectories(root), { root }).findings, []);
});

test("endpoint allowance needs a complete URL token: suffixes and queries are flagged", () => {
  for (const [label, text] of [
    ["suffix", `<p>${ingest}-private</p>`],
    ["path", `<p>${ingest}/x</p>`],
    ["query", `<p>${ingest}?y=1</p>`],
    ["host prefix", `<p>x${ingest}</p>`],
  ]) {
    const root = fixture({ ".next/server/app/index.html": text });
    const { findings } = findForbiddenStrings(clientOutputDirectories(root), { root });
    assert.ok(
      findings.some(({ rule }) => rule === "loopback-origin"),
      label,
    );
  }
  const escaped = fixture({
    ".next/server/app/index.html": `{\\"u\\":\\"${ingest}\\"} ${ingest}.`,
  });
  const { findings } = findForbiddenStrings(clientOutputDirectories(escaped), { root: escaped });
  assert.deepEqual(
    findings.map(({ rule }) => rule),
    ["loopback-origin"],
    "trailing dot is not a boundary",
  );
});

test("analytics write keys are found in JSON-escaped serialized payloads", () => {
  const key = "abcd1234".repeat(3);
  for (const payload of [
    `self.__next_f.push([1,"{\\"writeKey\\":\\"${key}\\"}"])`,
    `{"ingest_token":"${key}"}`,
    `self.__next_f.push([1,"{\\\\\\"writeKey\\\\\\":\\\\\\"${key}\\\\\\"}"])`,
  ]) {
    const root = fixture({ ".next/server/app/index.html": payload });
    const { findings } = findForbiddenStrings(clientOutputDirectories(root), { root });
    assert.ok(
      findings.some(({ rule }) => rule === "analytics-write-key"),
      payload,
    );
  }
});
