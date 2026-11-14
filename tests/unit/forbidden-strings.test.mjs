import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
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

function fixture(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), "portfolio-forbidden-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  return root;
}

test("every rule has a probe and each probe is detected by its rule", (t) => {
  assert.deepEqual(Object.keys(probes).sort(), forbiddenRules.map(({ id }) => id).sort());
  for (const [rule, probe] of Object.entries(probes)) {
    const root = fixture(t, {
      ".next/static/chunks/app.js": `var x=${JSON.stringify("pad")};${probe}`,
    });
    const { findings } = findForbiddenStrings(clientOutputDirectories(root), { root });
    assert.ok(
      findings.some((finding) => finding.rule === rule),
      `${rule} not detected`,
    );
  }
});

test("clean client output passes and prerendered HTML is covered", (t) => {
  const clean = fixture(t, {
    ".next/static/chunks/app.js": "console.log('hello')",
    ".next/server/app/index.html": "<html></html>",
  });
  const result = findForbiddenStrings(clientOutputDirectories(clean), { root: clean });
  assert.deepEqual(result, { findings: [], fileCount: 2 });
  const leaky = fixture(t, { ".next/server/app/index.html": probes["provider-key-aws"] });
  const { findings } = findForbiddenStrings(clientOutputDirectories(leaky), { root: leaky });
  assert.deepEqual(findings, [{ file: ".next/server/app/index.html", rule: "provider-key-aws" }]);
});

test("a missing output directory is skipped, not an error", (t) => {
  const root = fixture(t, {});
  assert.deepEqual(findForbiddenStrings(clientOutputDirectories(root), { root }), {
    findings: [],
    fileCount: 0,
  });
});
