import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "vitest";

const directory = path.resolve(import.meta.dirname, "../../public/fonts");
const maxBytes = 100 * 1024;
const maxFamilies = 2;

const fontFiles = readdirSync(directory).filter((name) => name.endsWith(".woff2"));
const family = (name: string) => name.split("-latin-")[0];

test("self-hosted fonts stay within the PF-D21 budget", () => {
  const total = fontFiles.reduce((sum, name) => sum + statSync(path.join(directory, name)).size, 0);
  assert.ok(total <= maxBytes, `font bytes ${total} exceed ${maxBytes}`);
  assert.ok(new Set(fontFiles.map(family)).size <= maxFamilies);
});

test("every font file is a latin variable woff2 with its OFL text", () => {
  assert.ok(fontFiles.length > 0);
  for (const name of fontFiles) {
    assert.match(name, /-latin-wght-normal\.woff2$/);
    assert.equal(readFileSync(path.join(directory, name)).subarray(0, 4).toString(), "wOF2");
    const license = path.join(directory, `${family(name)}-LICENSE.txt`);
    assert.match(readFileSync(license, "utf8"), /SIL OPEN FONT LICENSE Version 1\.1/);
  }
});
