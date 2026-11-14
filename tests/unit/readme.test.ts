import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const readme = readFileSync(path.join(root, "README.md"), "utf8");

const REQUIRED_HEADINGS = [
  "Why",
  "Highlights",
  "Architecture",
  "Quickstart",
  ["Usage", "Demo / Proof", "Where it runs"],
  "Quality",
  "Documentation",
  "Ecosystem",
  "Contributing and security",
  "Scope and limits",
  "License",
] as const;

const SKIPPED_DOC_DIRECTORIES = new Set(["docs/master-plan/research"]);

/** Removes fenced code blocks so examples are not parsed as links or images. */
const withoutFences = (text: string) => text.replace(/^```[\s\S]*?^```/gm, "");

function markdownFiles(directory: string): string[] {
  const relative = path.relative(root, directory).split(path.sep).join("/");
  if (SKIPPED_DOC_DIRECTORIES.has(relative)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(full);
    return entry.name.endsWith(".md") ? [full] : [];
  });
}

test("README length is within the ecosystem template bounds", () => {
  const lines = readme.trimEnd().split("\n").length;
  assert.ok(lines >= 80 && lines <= 180, `README has ${lines} lines; expected 80-180`);
});

test("README has the required headings in template order", () => {
  const headings = [...readme.matchAll(/^## (.+)$/gm)].map((match) => match[1].trim());
  let cursor = -1;
  for (const required of REQUIRED_HEADINGS) {
    const options: readonly string[] = typeof required === "string" ? [required] : required;
    const index = headings.findIndex((heading, i) => i > cursor && options.includes(heading));
    assert.ok(index > cursor, `missing or out of order heading: ${options.join(" | ")}`);
    cursor = index;
  }
});

test("README has at most three badges, no TODO and alt text on every image", () => {
  const body = withoutFences(readme);
  const badges = [...body.matchAll(/<img\b[^>]*\bsrc=['"]([^'"]+)['"][^>]*>/g)].filter(([, src]) =>
    /badge\.svg|img\.shields\.io/.test(src),
  );
  assert.ok(badges.length <= 3, `README has ${badges.length} badges; expected at most 3`);
  assert.doesNotMatch(readme, /\bTODO\b/i);
  for (const [tag] of body.matchAll(/<img\b[^>]*>/g)) {
    assert.match(tag, /\balt=(?:"[^"]*"|'[^']*')/, `image without alt attribute: ${tag}`);
  }
  for (const [image] of body.matchAll(/!\[([^\]]*)\]\([^)]*\)/g)) {
    assert.doesNotMatch(image, /^!\[\]/, `Markdown image without alt text: ${image}`);
  }
});

test("relative Markdown links and image sources in README and docs resolve", () => {
  const files = [path.join(root, "README.md"), ...markdownFiles(path.join(root, "docs"))];
  const missing: string[] = [];
  for (const file of files) {
    const text = withoutFences(readFileSync(file, "utf8"));
    const targets = [
      ...[...text.matchAll(/\]\(([^\s)]+)/g)].map((match) => match[1]),
      ...[...text.matchAll(/\b(?:src|srcset|href)=['"]([^'"\s]+)['"]/g)].map((match) => match[1]),
    ];
    for (const target of targets) {
      const clean = target.split("#")[0];
      if (!clean || /^[a-z][a-z\d+.-]*:/i.test(clean)) continue;
      const resolved = path.resolve(path.dirname(file), decodeURIComponent(clean));
      if (!existsSync(resolved)) missing.push(`${path.relative(root, file)}: ${target}`);
    }
  }
  assert.deepEqual(missing, []);
});
