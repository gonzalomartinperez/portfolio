import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import { parseDocument } from "yaml";
import { repositoryFiles } from "../helpers/repository-fixture.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const files = () => repositoryFiles(root);

test("source text is valid UTF-8", () => {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (const file of files().filter((name) => /\.(md|json|yml|yaml|mjs|ts|tsx|css)$/.test(name))) {
    assert.doesNotThrow(() => decoder.decode(readFileSync(path.join(root, file))), file);
  }
});

test("inline Markdown file links resolve", () => {
  for (const file of files().filter((name) => name.endsWith(".md"))) {
    for (const match of read(file).matchAll(/\]\(([^\s)]+)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || /^[a-z][a-z\d+.-]*:/i.test(target)) continue;
      assert.ok(
        existsSync(path.resolve(root, path.dirname(file), decodeURIComponent(target))),
        `${file}: missing ${target}`,
      );
    }
  }
});

test("software licensing preserves the MIT text, metadata and separate content scope", () => {
  const license = read("LICENSE").replaceAll("\r\n", "\n").trim();
  const heading = /^MIT License\n\nCopyright \(c\) \d{4}(?:-\d{4})? [^\n]+\n\n/;
  assert.match(license, heading);
  const terms = license.replace(heading, "").replace(/\s+/g, " ");
  // The official MIT terms stay intact; scope and third-party notices belong outside LICENSE.
  assert.equal(
    createHash("sha256").update(terms).digest("hex"),
    "fe2a9817987f862eaced948f0468c7f51d2fedfc48c5c505b246a49a3870e9a5",
  );
  for (const directory of ["", "tools/api-contract/"]) {
    const manifest = JSON.parse(read(`${directory}package.json`));
    const lock = JSON.parse(read(`${directory}package-lock.json`));
    assert.equal(manifest.license, "MIT", directory);
    assert.equal(lock.packages[""].license, manifest.license, directory);
    assert.equal(manifest.private, true, "Licensing does not authorize npm publication");
  }
  const readme = read("README.md");
  assert.match(readme, /^## Software license$/m);
  assert.match(readme, /\[MIT License\]\(LICENSE\)/);
  assert.match(readme, /\[content scope and third-party notices\]\(NOTICE\.md\)/);
  const notice = read("NOTICE.md");
  for (const section of [
    "Original software",
    "Personal content and media",
    "Third-party materials",
  ])
    assert.ok(notice.includes(`## ${section}`), section);
  for (const location of [
    "content/",
    "public/documents/",
    "public/brands/",
    "public/images/solar-system/",
    "docs/gallery/",
  ])
    assert.ok(notice.includes(location), location);
});

test("Claude skill symlinks preserve canonical metadata and targets", () => {
  const directories = (base: string) =>
    readdirSync(path.join(root, base), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name)
      .sort();
  const names = directories(".agents/skills");
  assert.deepEqual(directories(".claude/skills"), names);
  for (const name of names) {
    const canonical = `.agents/skills/${name}/SKILL.md`;
    const adapter = `.claude/skills/${name}/SKILL.md`;
    const metadata = (file: string) => {
      const content = read(file).replaceAll("\r\n", "\n");
      const frontmatter = content.match(/^---\n([\s\S]*?)\n---/);
      assert.ok(frontmatter, `${file}: missing frontmatter`);
      const document = parseDocument(frontmatter[1], { uniqueKeys: true, version: "1.2" });
      assert.deepEqual(document.errors, [], `${file}: invalid YAML`);
      const fields = document.toJS({ maxAliasCount: 0 });
      assert.ok(fields && typeof fields === "object" && !Array.isArray(fields));
      assert.ok(
        fields["disable-model-invocation"] === undefined ||
          fields["disable-model-invocation"] === false,
        `${file}: task-based implicit selection must remain available`,
      );
      return ["name", "description"].map((field) => {
        const value = fields[field];
        assert.ok(typeof value === "string" && value.trim(), `${file}: missing ${field}`);
        return value;
      });
    };
    assert.deepEqual(metadata(adapter), metadata(canonical), name);
    const link = path.join(root, ".claude/skills", name);
    assert.ok(lstatSync(link).isSymbolicLink(), name);
    assert.equal(readlinkSync(link), `../../.agents/skills/${name}`, name);
    assert.equal(realpathSync(link), realpathSync(path.dirname(path.join(root, canonical))), name);
  }
});

test("Next.js and SWC WASM versions agree with the lockfile", () => {
  const manifest = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  const next = manifest.dependencies.next;
  assert.match(next, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.devDependencies["@next/swc-wasm-nodejs"], next);
  assert.equal(lock.packages["node_modules/next"].version, next);
  assert.equal(lock.packages["node_modules/@next/swc-wasm-nodejs"].version, next);
  assert.deepEqual(lock.packages[""].dependencies, manifest.dependencies);
  assert.deepEqual(lock.packages[""].devDependencies, manifest.devDependencies);
});

test("paired CI preserves enabled QA, disabled hosting and immutable browser runtimes", () => {
  const workflow = read(".github/workflows/ci.yml");
  const jobs = new Map(
    [
      ...workflow.matchAll(/^ {2}([a-z][a-z-]*):\n([\s\S]*?)(?=^ {2}[a-z][a-z-]*:|$(?![\s\S]))/gm),
    ].map(([, id, body]) => [id, body]),
  );
  const browser = jobs.get("browser");
  const hosting = jobs.get("hosting");
  assert.ok(browser);
  assert.ok(hosting);
  assert.match(workflow, /ASSISTANT_ENABLED: "true"/);
  assert.match(workflow, /ANALYTICS_ENABLED: "true"/);
  assert.match(hosting, /ASSISTANT_ENABLED: "false"/);
  assert.match(hosting, /ANALYTICS_ENABLED: "false"/);
  assert.match(hosting, /node-version: 24\.6\.0/);
  assert.match(hosting, /glibc 2\.28/);
  assert.match(hosting, /if \(!b\.isWasm\)/);
  assert.match(hosting, /npm run test:smoke/);
  assert.match(read(".github/workflows/ci.yml"), /name: Branch policy/);
  assert.match(read("playwright.config.ts"), /workers: 1,/);
  assert.match(read("playwright.config.ts"), /failOnFlakyTests: Boolean\(process\.env\.CI\)/);
  const version = JSON.parse(read("package.json")).devDependencies["@playwright/test"];
  const image = browser.match(
    /image: mcr\.microsoft\.com\/playwright:v([^\s]+)-noble@sha256:([a-f0-9]{64})/,
  );
  assert.ok(image);
  assert.equal(image[1], version);
  assert.match(browser, /options: --init --ipc=host/);
  assert.match(browser, /node tools\/check-browser-runtime\.mjs/);
  assert.doesNotMatch(browser, /playwright install|--privileged|SYS_ADMIN|npm run (check|build)/);
  assert.match(browser, /SHARD: \$\{\{ matrix\.shard \}\}/);
  assert.match(browser, /--test-list="\.artifacts\/ci\/shards\/\$\{SHARD\}\.txt"/);
});

// Jobs that only download report artifacts; every other download must verify the build archive.
const REPORT_ONLY_CONSUMERS = ["scorecard"];

test("consumers verify same-run archives before extraction and never rebuild", () => {
  for (const file of ["ci.yml", "nightly.yml"]) {
    const workflow = read(`.github/workflows/${file}`);
    assert.match(workflow, /defaults:\n {2}run:\n {4}shell: bash/);
    assert.match(workflow, /tar --exclude=\.next\/cache -cf - \.next \.artifacts\/ci \| gzip -1/);
    assert.match(workflow, /compression-level: 0/);
    const jobs = [
      ...workflow.matchAll(/^ {2}([a-z][a-z-]*):\n([\s\S]*?)(?=^ {2}[a-z][a-z-]*:|$(?![\s\S]))/gm),
    ];
    for (const [, id, body] of jobs) {
      if (!body.includes("actions/download-artifact@")) continue;
      // Explicit allowlist: report-only consumers download by pattern and never extract a build.
      if (REPORT_ONLY_CONSUMERS.includes(id)) {
        const downloads = body.split("actions/download-artifact@").length - 1;
        assert.equal(body.match(/^ {10}pattern: /gm)?.length, downloads, id);
        assert.doesNotMatch(body, /tar -xzf|enabled-build|run-id:|repository:|github-token:/, id);
        continue;
      }
      assert.match(
        body,
        /CI_ARTIFACT_SHA256: \$\{\{ needs\.(build|quality)\.outputs\.archive_sha256 \}\}/,
      );
      assert.ok(body.indexOf("ci-build-provenance.mjs verify") < body.indexOf("tar -xzf"), id);
      assert.ok(body.indexOf("tar -xzf") < body.indexOf("ci-build-artifact.mjs restore"), id);
      assert.doesNotMatch(body, /run-id:|repository:|github-token:|npm run (check|build)/);
    }
  }
});

test("architecture enforcement remains in the mandatory development check", () => {
  const manifest = JSON.parse(read("package.json"));
  assert.match(manifest.scripts["check:quality"], /^npm run test:architecture && /);
  assert.equal(
    manifest.scripts.check,
    "npm run check:quality && npm run build && npm run test:budget",
  );
  assert.equal(
    manifest.scripts["test:architecture"],
    "vitest run tests/unit/architecture.test.ts && node tools/architecture.mjs",
  );
  assert.match(read(".github/workflows/ci.yml"), /run: npm run check/);
});

test("direct toolchain versions are reproducible and aligned with the lockfile", () => {
  const manifest = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  for (const group of ["dependencies", "devDependencies"]) {
    assert.deepEqual(manifest[group], lock.packages[""][group]);
    for (const [name, version] of Object.entries(manifest[group] as Record<string, string>)) {
      assert.match(version, /^\d+\.\d+\.\d+$/, `Pin a stable exact version: ${name}`);
      assert.equal(lock.packages[`node_modules/${name}`].version, version, name);
    }
  }
  assert.match(read(".nvmrc").trim(), /^\d+\.\d+\.\d+$/);
  assert.match(manifest.packageManager, /^npm@\d+\.\d+\.\d+$/);
});

test("module aliases remain supported by the architecture resolver", () => {
  const config = JSON.parse(read("tsconfig.json"));
  assert.deepEqual(
    config.compilerOptions.paths,
    {
      "@/*": ["./src/*"],
      "@content": ["./content/index.ts"],
      "@content/*": ["./content/*"],
      "@config/*": ["./config/*"],
      "@contracts/*": ["./contracts/*"],
      "@media/*": ["./media/*"],
    },
    "Extend architecture resolution and its negative fixtures before adding aliases",
  );
  assert.equal(
    config.extends,
    undefined,
    "Inherited compiler aliases need explicit architecture support",
  );
});

test("source and build scans retain verified tooling and normalized transfers", () => {
  const workflow = read(".github/workflows/ci.yml");
  const secrets = workflow.split("  secrets:")[1].split("  quality:")[0];
  const build = workflow.split("  build:")[1].split("  hosting:")[0];
  for (const body of [secrets, build]) {
    assert.match(body, /fetch-depth: 0/);
    assert.match(body, /gitleaks\/releases\/download\/v8\.30\.1/);
    assert.match(body, /sha256sum --check --status/);
  }
  assert.match(secrets, /run: npm run test:secrets\n/);
  assert.match(build, /run: npm run test:secrets:artifacts\n/);
  assert.ok(
    build.indexOf("ci-build-artifact.mjs prepare") <
      build.indexOf("npm run test:secrets:artifacts"),
  );
  assert.ok(
    build.indexOf("npm run test:secrets:artifacts") <
      build.indexOf("ci-build-provenance.mjs create"),
  );
  const commands = JSON.parse(read("package.json")).scripts;
  assert.equal(
    commands["test:secrets"],
    "vitest run tests/unit/secret-scan.test.ts && node tools/secret-scan.mjs",
  );
  assert.equal(commands["test:secrets:artifacts"], "node tools/secret-scan.mjs --artifacts");
});

test("the Node 26 compatibility job stays separate, read-only and non-blocking", () => {
  const source = read(".github/workflows/compat-node26.yml");
  const workflow = parseDocument(source).toJS();
  assert.deepEqual(workflow.permissions, {});
  assert.deepEqual(Object.keys(workflow.on).sort(), [
    "pull_request",
    "push",
    "schedule",
    "workflow_dispatch",
  ]);
  assert.deepEqual(Object.keys(workflow.jobs), ["node26"]);
  const job = workflow.jobs.node26;
  assert.deepEqual(job.permissions, { contents: "read" });
  assert.equal(job.env.npm_config_engine_strict, "false");
  assert.equal(job["runs-on"], "ubuntu-24.04");
  const uses = job.steps
    .filter((step: { uses?: string }) => step.uses)
    .map((step: { uses: string }) => step.uses);
  for (const action of uses) assert.match(action, /^[^@\s]+@[a-f\d]{40}$/);
  const checkout = job.steps.find((step: { uses?: string }) =>
    step.uses?.startsWith("actions/checkout@"),
  );
  assert.equal(checkout?.with?.["persist-credentials"], false);
  const setup = job.steps.find((step: { uses?: string }) =>
    step.uses?.startsWith("actions/setup-node@"),
  );
  assert.equal(setup?.with?.["node-version"], "26");
  const runs = job.steps.map((step: { run?: string }) => step.run ?? "").join("\n");
  for (const command of [/npm run build/, /npm run test:smoke/]) assert.match(runs, command);
  assert.match(read(".nvmrc"), /^24\./, "PF-D19: revisit compat-node26.yml when .nvmrc moves");
  const gate = parseDocument(read(".github/workflows/ci.yml")).toJS().jobs["ci-gate"];
  assert.ok(!gate.needs.includes("node26"));
});

test("branch policy accepts only bot-native and weekly grouped Dependabot branch names", () => {
  const source = read(".github/workflows/ci.yml").match(
    /PR_AUTHOR === 'dependabot\[bot\]'[^\n]*\n\s*&& (\/\^dependabot[^\n]+\$\/)\.test/,
  );
  assert.ok(source);
  const pattern = new RegExp(source[1].slice(1, -1));
  for (const branch of [
    "dependabot/npm_and_yarn/next-16.4.6",
    "dependabot/github_actions/actions/checkout-7",
    "dependabot/develop/weekly_all-92543d3f2a",
    "dependabot/develop/weekly-16552b0e40",
  ])
    assert.match(branch, pattern);
  for (const branch of [
    "dependabot/develop/weekly_all-",
    "dependabot/develop/other-92543d3f2a",
    "dependabot/develop/weekly-",
    "dependabot/develop/weekly_all-92543d3f2a/extra",
    "xdependabot/develop/weekly_all-92543d3f2a",
    "dependabot/pip/requests",
  ])
    assert.doesNotMatch(branch, pattern);
});

test("security.txt follows RFC 9116 and stays valid for at least 30 more days", () => {
  const fields = new Map(
    read("public/.well-known/security.txt")
      .trim()
      .split("\n")
      .map((line) => line.split(/: ([\s\S]*)/).slice(0, 2) as [string, string]),
  );
  assert.equal(
    fields.get("Contact"),
    "https://github.com/gonzalomartinperez/portfolio/security/advisories/new",
  );
  assert.equal(fields.get("Canonical"), "https://gonzalomartinperez.com/.well-known/security.txt");
  assert.match(fields.get("Policy") ?? "", /\/SECURITY\.md$/);
  assert.match(fields.get("Expires") ?? "", /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
  const expires = Date.parse(fields.get("Expires") ?? "");
  // Renew yearly (next: 2027-10-14); an expired file is invalid under RFC 9116.
  assert.ok(expires > Date.now(), "security.txt has expired: renew Expires");
  assert.ok(expires - Date.now() < 366 * 24 * 60 * 60 * 1000, "Expires must be within a year");
});

test("standards caller workflows stay pinned, least-privilege and gate-aware", () => {
  const lock = JSON.parse(read("standards.lock")).standards;
  for (const file of ["deps-weekly-guard.yml", "vuln-daily.yml", "drift.yml"]) {
    const source = read(`.github/workflows/${file}`);
    const workflow = parseDocument(source).toJS();
    assert.deepEqual(workflow.permissions, {}, file);
    assert.equal(Object.hasOwn(workflow.on, "pull_request_target"), false, file);
    for (const [id, job] of Object.entries(
      workflow.jobs as Record<string, { uses: string; permissions: Record<string, string> }>,
    )) {
      assert.match(
        job.uses,
        new RegExp(
          `^gonzalomartinperez/engineering-standards/\\.github/workflows/${file}@${lock.commit}$`,
        ),
        `${file}:${id} must pin the standards.lock commit`,
      );
      assert.equal(job.permissions["id-token"], undefined, `${file}:${id}`);
    }
  }
  const guard = parseDocument(read(".github/workflows/deps-weekly-guard.yml")).toJS();
  assert.equal(Object.hasOwn(guard.on, "pull_request"), false, "Dependabot runs are read-only");
  const gate = parseDocument(read(".github/workflows/ci.yml")).toJS().jobs["ci-gate"].name;
  assert.equal(guard.jobs.guard.with["gate-check-name"], gate);
});

test("installs never run dependency lifecycle scripts and engines stay strict", () => {
  const npmrc = read(".npmrc")
    .split("\n")
    .map((line) => line.trim());
  for (const setting of ["ignore-scripts=true", "engine-strict=true", "save-exact=true"])
    assert.ok(npmrc.includes(setting), setting);
  // Allow-list of packages that declare an install script. `ignore-scripts=true` still blocks
  // them; fsevents is a macOS-only optional dependency of Vitest's bundler and is never built here.
  const allowed = new Set<string>(["fsevents"]);
  const scripted = ["package-lock.json", "tools/api-contract/package-lock.json"]
    .flatMap((file) =>
      Object.entries(
        JSON.parse(read(file)).packages as Record<string, { hasInstallScript?: boolean }>,
      ),
    )
    .filter(([, entry]) => entry.hasInstallScript)
    .map(([name]) => name.replace(/^.*node_modules\//, ""));
  assert.deepEqual(
    scripted.filter((name) => !allowed.has(name)),
    [],
  );
});
