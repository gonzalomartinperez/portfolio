import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, test } from "vitest";

/** Exercises tools/check-skills.py against disposable catalogs (PF-M3-12). */
const root = path.resolve(import.meta.dirname, "../..");
const script = path.join(root, "tools/check-skills.py");
const temporary: string[] = [];

const frontmatter = (name: string, description: string) =>
  `---\nname: ${name}\ndescription: ${description}\nmetadata:\n  owner: owner\n  last-reviewed: 2026-11-14\n  version: 1.0.0\n---\n\n`;

function queries(overrides: Partial<{ positives: string[]; negatives: string[] }> = {}) {
  const make = (prefix: string, flag: boolean, list?: string[]) =>
    (list ?? Array.from({ length: 10 }, (_, index) => `${prefix} ${index}`)).map(
      (query, index) => ({
        query,
        should_trigger: flag,
        split: index < 6 ? "train" : "validation",
      }),
    );
  return {
    queries: [
      ...make("do the thing", true, overrides.positives),
      ...make("unrelated request", false, overrides.negatives),
    ],
  };
}

interface Options {
  description?: string;
  body?: string;
  triggers?: unknown;
  evals?: unknown;
  link?: boolean;
}

function catalog(options: Options = {}) {
  const base = mkdtempSync(path.join(tmpdir(), "skills-check-"));
  temporary.push(base);
  const skill = path.join(base, ".agents/skills/demo-skill");
  mkdirSync(path.join(skill, "evals"), { recursive: true });
  mkdirSync(path.join(base, ".claude/skills"), { recursive: true });
  writeFileSync(
    path.join(skill, "SKILL.md"),
    frontmatter(
      "demo-skill",
      options.description ?? "Use when testing the checker. Not for real work.",
    ) + (options.body ?? "# Demo\n\nRun `npm run lint`.\n"),
  );
  writeFileSync(
    path.join(skill, "evals/triggers.json"),
    JSON.stringify(options.triggers ?? queries()),
  );
  writeFileSync(
    path.join(skill, "evals/evals.json"),
    JSON.stringify(
      options.evals ?? {
        evals: [
          { prompt: "a", assertions: ["x"] },
          { prompt: "b", assertions: ["y"] },
        ],
      },
    ),
  );
  writeFileSync(path.join(base, "package.json"), JSON.stringify({ scripts: { lint: "biome" } }));
  if (options.link !== false) {
    symlinkSync("../../.agents/skills/demo-skill", path.join(base, ".claude/skills/demo-skill"));
  }
  return base;
}

function run(base: string) {
  const result = spawnSync(
    "python3",
    [
      "-I",
      script,
      "--skills",
      path.join(base, ".agents/skills"),
      "--claude-links",
      path.join(base, ".claude/skills"),
      "--package",
      path.join(base, "package.json"),
      "--today",
      "2026-11-14",
    ],
    { encoding: "utf8" },
  );
  return { status: result.status, output: result.stdout + result.stderr };
}

afterEach(() => {
  for (const directory of temporary.splice(0)) rmSync(directory, { recursive: true, force: true });
});

test("a complete skill passes", () => {
  const result = run(catalog());
  assert.equal(result.status, 0, result.output);
});

test("rejects a description without the Use when and Not for pattern", () => {
  const result = run(catalog({ description: "Helps with things." }));
  assert.equal(result.status, 1);
  assert.match(result.output, /Use when/);
  assert.match(result.output, /Not for/);
});

test("rejects a body over 120 lines", () => {
  const result = run(catalog({ body: `${"line\n".repeat(130)}` }));
  assert.equal(result.status, 1);
  assert.match(result.output, /body has \d+ lines \(cap 120\)/);
});

test("rejects an npm script that package.json does not define", () => {
  const result = run(catalog({ body: "Run `npm run nonexistent`.\n" }));
  assert.equal(result.status, 1);
  assert.match(result.output, /npm run nonexistent/);
});

test("rejects a broken relative link", () => {
  const result = run(catalog({ body: "See [guide](references/missing.md).\n" }));
  assert.equal(result.status, 1);
  assert.match(result.output, /does not resolve/);
});

test("requires a relative symlink for every skill", () => {
  const result = run(catalog({ link: false }));
  assert.equal(result.status, 1);
  assert.match(result.output, /relative symlink/);
});

test("rejects trigger sets with the wrong counts", () => {
  const short = queries({ positives: ["a", "b", "c", "d", "e", "f", "g"] });
  const result = run(catalog({ triggers: short }));
  assert.equal(result.status, 1);
  assert.match(result.output, /8-10 positive and 8-10 negative/);
});

test("rejects a query that is both positive and negative", () => {
  const shared = Array.from({ length: 10 }, (_, index) => `shared ${index}`);
  const result = run(catalog({ triggers: queries({ positives: shared, negatives: shared }) }));
  assert.equal(result.status, 1);
  assert.match(result.output, /both positive and negative/);
});

test("rejects a validation share outside 30-50 percent", () => {
  const data = queries();
  for (const item of data.queries) item.split = "train";
  const result = run(catalog({ triggers: data }));
  assert.equal(result.status, 1);
  assert.match(result.output, /validation share/);
});

test("requires two or three output evals with assertions", () => {
  const result = run(catalog({ evals: { evals: [{ prompt: "a", assertions: [] }] } }));
  assert.equal(result.status, 1);
  assert.match(result.output, /2-3 output evals/);
  assert.match(result.output, /prompt and assertions/);
});

test("the committed catalog has every catalog skill except the M6 copy refresh", () => {
  const names = readdirSync(path.join(root, ".agents/skills")).sort();
  assert.deepEqual(names, [
    "animate-scene",
    "audit-accessibility",
    "audit-performance",
    "audit-visual",
    "change-content",
    "debug-issue",
    "evolve-design-system",
    "implement-task",
    "refresh-contract",
    "resume-refactor",
    "review-change",
    "score-repo",
    "specify-feature",
    "update-dependencies",
    "verify-release",
    "write-adr",
  ]);
});
