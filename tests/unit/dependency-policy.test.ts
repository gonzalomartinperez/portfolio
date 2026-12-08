import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { parseDocument } from "yaml";
import {
  classifyUpdate,
  createMetadataReader,
  identityReason,
  inspectReadiness,
  reviewDependency,
} from "../../tools/dependency-policy.ts";

// Negative cases deliberately mutate unvalidated JSON into invalid shapes.
// biome-ignore lint/suspicious/noExplicitAny: validator fixtures must permit malformed fields.
type MutableFixture = Record<string, any>;

const revision = (letter: string) => letter.repeat(40);
const bot = { login: "dependabot[bot]", id: 49699333 };
function snapshots(names = ["@types/react"]): {
  before: MutableFixture;
  after: MutableFixture;
  beforeLock: MutableFixture;
  afterLock: MutableFixture;
} {
  const before = {
    name: "portfolio",
    dependencies: { react: "19.3.1" },
    devDependencies: Object.fromEntries(names.map((name) => [name, "19.3.0"])),
  };
  const after = structuredClone(before);
  const beforeLock: MutableFixture = {
    name: "portfolio",
    lockfileVersion: 3,
    packages: {
      "": structuredClone(before),
      "node_modules/react": { version: "19.3.1", integrity: "unchanged" },
      ...Object.fromEntries(
        names.map((name) => [
          `node_modules/${name}`,
          {
            dev: true,
            version: "19.3.0",
            resolved: `https://registry.npmjs.org/${name}/-/${name.split("/").at(-1)}-19.3.0.tgz`,
            integrity: `sha512-${"A".repeat(86)}==`,
          },
        ]),
      ),
    },
  };
  const afterLock = structuredClone(beforeLock);
  for (const name of names) {
    after.devDependencies[name] = "19.3.1";
    afterLock.packages[""].devDependencies[name] = "19.3.1";
    afterLock.packages[`node_modules/${name}`].version = "19.3.1";
    afterLock.packages[`node_modules/${name}`].resolved =
      `https://registry.npmjs.org/${name}/-/${name.split("/").at(-1)}-19.3.1.tgz`;
  }
  return { before, after, beforeLock, afterLock };
}
function metadata(): MutableFixture {
  const repo = { full_name: "gonzalomartinperez/portfolio", id: 1 };
  return {
    pr: {
      node_id: "synthetic-pr-node",
      state: "open",
      draft: false,
      user: bot,
      commits: 1,
      changed_files: 2,
      head: { ref: "dependabot/npm_and_yarn/reviewed-updates", sha: revision("a"), repo },
      base: { ref: "develop", sha: revision("b"), repo },
    },
    commits: [
      {
        author: bot,
        sha: revision("a"),
        commit: { verification: { verified: true, reason: "valid" } },
      },
    ],
    files: ["package.json", "package-lock.json"].map((filename) => ({
      filename,
      status: "modified",
      sha: revision("c"),
    })),
  };
}

test("single and grouped stable dev-tool patch snapshots are candidates, never merge permission", () => {
  for (const names of [["@types/react"], ["@types/react", "@types/react-dom"]])
    assert.equal(classifyUpdate(snapshots(names)), "patch-candidate-manual-merge");
});

test("minor, major, prerelease, zero-major, ranges, downgrade and unchanged versions remain manual", () => {
  for (const value of [
    "19.4.0",
    "20.0.0",
    "19.3.1-rc.1",
    "0.3.2",
    "^19.3.1",
    "19.2.9",
    "19.3.0",
    "19.03.1",
    null,
  ]) {
    const input = snapshots();
    input.after.devDependencies["@types/react"] = value;
    assert.notEqual(classifyUpdate(input), "patch-candidate-manual-merge");
  }
});

test("frameworks, unknown tools, installed code and new or removed direct packages remain manual", () => {
  for (const name of [
    "next",
    "@playwright/test",
    "@types/node",
    "@biomejs/biome",
    "unknown-tool",
  ]) {
    assert.equal(classifyUpdate(snapshots([name])), "manual-package-scope");
  }
  for (const mutate of [
    (input: MutableFixture) => {
      delete input.before.devDependencies["@types/react"];
    },
    (input: MutableFixture) => {
      delete input.after.devDependencies["@types/react"];
    },
    (input: MutableFixture) => {
      input.after.scripts = { postinstall: "synthetic-untrusted-command" };
    },
    (input: MutableFixture) => {
      input.after.dependencies.react = "19.3.2";
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/react"].version = "19.3.2";
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/new-transitive"] = { version: "1.0.0" };
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/@types/react"].hasInstallScript = true;
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/@types/react"].resolved =
        "https://untrusted.invalid/tool.tgz";
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/@types/react"].integrity = "not-integrity";
    },
    (input: MutableFixture) => {
      input.afterLock.packages[""].devDependencies["@types/react"] = "19.3.9";
    },
    (input: MutableFixture) => {
      input.afterLock.packages["node_modules/@types/react"].dependencies = { unexpected: "*" };
    },
    (input: MutableFixture) => {
      input.afterLock.lockfileVersion = 2;
    },
  ]) {
    const input = snapshots();
    mutate(input);
    assert.notEqual(classifyUpdate(input), "patch-candidate-manual-merge");
  }
});

test("identity requires exact same-repository bot, base and complete verified commit/file scope", () => {
  const valid = metadata();
  assert.equal(identityReason(valid.pr, valid.commits, valid.files, revision("b")), null);
  for (const ref of [
    "dependabot/develop/weekly-16552b0e40",
    "dependabot/develop/weekly_all-92543d3f2a",
  ]) {
    const grouped = metadata();
    grouped.pr.head.ref = ref;
    assert.equal(identityReason(grouped.pr, grouped.commits, grouped.files, revision("b")), null);
  }
  for (const mutate of [
    (input: MutableFixture) => {
      input.pr.user = { ...bot, id: 2 };
    },
    (input: MutableFixture) => {
      input.pr.head.repo = { full_name: "outsider/portfolio", id: 2 };
    },
    (input: MutableFixture) => {
      input.pr.base.ref = "main";
    },
    (input: MutableFixture) => {
      input.pr.head.ref = "dependabot/github_actions/group";
    },
    (input: MutableFixture) => {
      input.pr.head.ref = "dependabot/develop/weekly_all-";
    },
    (input: MutableFixture) => {
      input.pr.head.ref = "dependabot/develop/other-group-abc123";
    },
    (input: MutableFixture) => {
      input.pr.head.ref = "xdependabot/develop/weekly_all-abc123";
    },
    (input: MutableFixture) => {
      input.pr.draft = true;
    },
    (input: MutableFixture) => {
      input.pr.commits = 2;
    },
    (input: MutableFixture) => {
      input.commits.push(structuredClone(input.commits[0]));
      input.pr.commits = 2;
    },
    (input: MutableFixture) => {
      input.commits[0].author = { login: "human", id: 3 };
    },
    (input: MutableFixture) => {
      input.commits[0].commit.verification.verified = false;
    },
    (input: MutableFixture) => {
      input.commits[0].sha = revision("d");
    },
    (input: MutableFixture) => {
      input.pr.changed_files = 3;
    },
    (input: MutableFixture) => {
      input.files[0].filename = ".github/workflows/ci.yml";
    },
    (input: MutableFixture) => {
      input.files[0].status = "added";
    },
    (input: MutableFixture) => {
      input.files[0].previous_filename = "other.json";
    },
  ]) {
    const input = structuredClone(valid);
    mutate(input);
    assert.notEqual(identityReason(input.pr, input.commits, input.files, revision("b")), null);
  }
  assert.notEqual(identityReason(valid.pr, valid.commits, valid.files, revision("d")), null);
});

function fakeApi(changeFinal = false) {
  const data = metadata();
  const input = snapshots();
  let reads = 0;
  const blob = (payload: unknown) => {
    const bytes = Buffer.from(JSON.stringify(payload));
    return {
      type: "file",
      encoding: "base64",
      size: bytes.length,
      sha: createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex"),
      content: bytes.toString("base64"),
    };
  };
  const values: Record<string, Record<string, ReturnType<typeof blob>>> = {
    [revision("a")]: {
      "package.json": blob(input.after),
      "package-lock.json": blob(input.afterLock),
    },
    [revision("b")]: {
      "package.json": blob(input.before),
      "package-lock.json": blob(input.beforeLock),
    },
  };
  for (const file of data.files) file.sha = values[revision("a")][file.filename].sha;
  const paths: string[] = [];
  const api = async (path: string): Promise<MutableFixture> => {
    paths.push(path);
    if (path.endsWith("/pulls/1")) {
      reads++;
      return changeFinal && reads > 1
        ? { ...data.pr, head: { ...data.pr.head, sha: revision("d") } }
        : data.pr;
    }
    if (path.includes("/commits?")) return data.commits;
    if (path.includes("/files?")) return data.files;
    if (path.endsWith("/git/ref/heads/develop")) return { object: { sha: revision("b") } };
    const ref = path.slice(-40);
    if (path.includes("/git/trees/"))
      return {
        truncated: false,
        tree: Object.entries(values[ref]).map(([path, value]) => ({
          path,
          sha: value.sha,
          mode: "100644",
          type: "blob",
        })),
      };
    return values[ref][path.includes("package-lock.json") ? "package-lock.json" : "package.json"];
  };
  return { api, paths };
}

test("read-only review uses identified base/head JSON snapshots, never workflow code or mutation", async () => {
  const { api, paths } = fakeApi();
  assert.equal(await reviewDependency(api, 1), "patch-candidate-manual-merge");
  assert.equal(paths.filter((path) => path.includes("/contents/")).length, 4);
  for (const path of paths.filter((path) => path.includes("/contents/")))
    assert.match(path, /\/contents\/package(?:-lock)?\.json\?ref=[ab]{40}$/);
  assert.ok(paths.every((path) => !/merge|check-runs|approvals|reviews/.test(path)));
});

test("head race and unavailable GitHub metadata never become candidates", async () => {
  assert.equal(await reviewDependency(fakeApi(true).api, 1), "manual-snapshot-changed");
  await assert.rejects(
    reviewDependency(async () => {
      throw Error("synthetic unavailable");
    }, 1),
  );
});

test("symlink/truncated trees, forged blob contents and stale base snapshots are rejected", async () => {
  for (const mutate of [
    (path: string, value: MutableFixture) => {
      if (path.includes("/git/trees/")) value.tree[0].mode = "120000";
    },
    (path: string, value: MutableFixture) => {
      if (path.includes("/git/trees/")) value.truncated = true;
    },
    (path: string, value: MutableFixture) => {
      if (path.includes("/contents/")) value.content = Buffer.from("{}").toString("base64");
    },
    (path: string, value: MutableFixture) => {
      if (path.includes("/contents/")) value.sha = revision("d");
    },
  ]) {
    const fixture = fakeApi();
    await assert.rejects(
      reviewDependency(async (path: string) => {
        const value = structuredClone(await fixture.api(path));
        mutate(path, value);
        return value;
      }, 1),
    );
  }
  const fixture = fakeApi();
  assert.equal(
    await reviewDependency(
      async (path: string) =>
        path.endsWith("/git/ref/heads/develop")
          ? { object: { sha: revision("d") } }
          : fixture.api(path),
      1,
    ),
    "manual-identity-or-base",
  );
});

function visibleProtection() {
  return {
    data: {
      repository: {
        ref: {
          branchProtectionRule: {
            requiresStatusChecks: true,
            requiresStrictStatusChecks: true,
            isAdminEnforced: true,
            allowsForcePushes: false,
            allowsDeletions: false,
            requiresConversationResolution: true,
            requiresApprovingReviews: true,
            requiredApprovingReviewCount: 0,
            requiredStatusChecks: ["ci-gate"].map((context) => ({
              context,
              app: { databaseId: 15368 },
            })),
          },
        },
      },
    },
  };
}

test("workflow-token visibility probe reports manual state without any mutation or existing PR", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const reader = createMetadataReader("synthetic-workflow-token", async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    return Response.json(
      String(url).endsWith("/graphql")
        ? visibleProtection()
        : {
            full_name: "gonzalomartinperez/portfolio",
            allow_auto_merge: false,
          },
    );
  });
  assert.deepEqual(await inspectReadiness(reader), {
    status: "inspectable",
    automation: "manual",
    nativeAutoMergeEnabled: false,
    requiredApprovals: 0,
  });
  assert.equal(calls.length, 2);
  const graphql = calls.find((call) => call.url.endsWith("/graphql"));
  assert.ok(graphql);
  assert.equal(graphql.init.method, "POST");
  assert.equal(new Headers(graphql.init.headers).get("Content-Type"), "application/json");
  assert.match(JSON.parse(graphql.init.body as string).query, /^query\s/);
  const repositoryCall = calls.find((call) => !call.url.endsWith("/graphql"));
  assert.ok(repositoryCall);
  assert.equal(repositoryCall.init.method, "GET");
});

test("denied or incomplete protection metadata is blocked, never a permission escalation", async () => {
  for (const api of [
    async () => {
      throw Error("synthetic denied body must not escape");
    },
    async () => ({}),
    async (path: string) =>
      path === "/graphql"
        ? visibleProtection()
        : { full_name: "wrong/repo", allow_auto_merge: false },
  ]) {
    const result = await inspectReadiness(api);
    assert.equal(result.status, "blocked");
    assert.equal(result.automation, "manual");
    assert.ok(!JSON.stringify(result).includes("synthetic denied"));
  }
});

test("metadata transport rejects every arbitrary GraphQL body and off-repository path before fetch", async () => {
  const reader = createMetadataReader("synthetic", async () => {
    assert.fail("must not reach fetch");
  });
  for (const [path, body] of [
    [
      "/graphql",
      {
        query:
          'mutation { enablePullRequestAutoMerge(input:{pullRequestId:"synthetic"}){clientMutationId}}',
      },
    ],
    ["/graphql", { query: "query { viewer { login } }" }],
    ["/repos/gonzalomartinperez/portfolio/check-runs", { name: "synthetic-write" }],
    ["/repos/other/repo"],
  ])
    await assert.rejects(reader(path as string, body), /Unsupported metadata read/);
});

test("the weekly group config follows the standard and the assessment stays local", () => {
  assert.equal(
    existsSync(new URL("../../.github/workflows/dependency-policy.yml", import.meta.url)),
    false,
  );
  const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  assert.match(manifest.scripts["check:quality"], /npm run test:dependency-policy/);
  const config = parseDocument(
    readFileSync(new URL("../../.github/dependabot.yml", import.meta.url), "utf8"),
  ).toJS();
  assert.deepEqual(Object.keys(config["multi-ecosystem-groups"]), ["weekly"]);
  const group = config["multi-ecosystem-groups"].weekly;
  assert.deepEqual(group.schedule, {
    interval: "weekly",
    day: "monday",
    time: "09:00",
    timezone: "America/Argentina/Buenos_Aires",
  });
  assert.equal(group["target-branch"], "develop");
  assert.equal(group["open-pull-requests-limit"], 1);
  assert.deepEqual(group["commit-message"], { prefix: "chore(deps)" });
  assert.deepEqual(group.labels, ["dependencies"]);
  assert.deepEqual(
    config.updates.map((entry: Record<string, string>) => [
      entry["package-ecosystem"],
      entry.directory,
    ]),
    [
      ["npm", "/"],
      ["npm", "/tools/api-contract"],
      ["github-actions", "/"],
    ],
  );
  assert.deepEqual(config.updates[0].ignore, [
    { "dependency-name": "@types/node", "update-types": ["version-update:semver-major"] },
  ]);
  assert.deepEqual(config.updates[1].ignore, [
    { "dependency-name": "typescript", "update-types": ["version-update:semver-major"] },
  ]);
  for (const entry of config.updates) {
    assert.equal(entry["multi-ecosystem-group"], "weekly");
    assert.deepEqual(entry.patterns, ["*"]);
    for (const key of ["open-pull-requests-limit", "commit-message", "labels"])
      assert.equal(Object.hasOwn(entry, key), false, `${key} belongs on the group`);
    const semver = Object.keys(entry.cooldown).filter((key) => key.startsWith("semver-"));
    assert.deepEqual(
      semver,
      entry["package-ecosystem"] === "npm" ? ["semver-major-days", "semver-patch-days"] : [],
    );
  }
});

test("a legacy-named check cannot replace the canonical full aggregate", async () => {
  const metadata = visibleProtection();
  metadata.data.repository.ref.branchProtectionRule.requiredStatusChecks[0].context =
    "Quality checks";
  const result = await inspectReadiness(async (path: string) =>
    path === "/graphql"
      ? metadata
      : {
          full_name: "gonzalomartinperez/portfolio",
          allow_auto_merge: false,
        },
  );
  assert.deepEqual(result, {
    status: "blocked",
    automation: "manual",
    reason: "protection-not-confirmed",
  });
});

test("classifyUpdate rejects non-object snapshots and manifests without devDependencies", () => {
  const base = snapshots();
  for (const key of ["before", "after", "beforeLock", "afterLock"] as const)
    for (const bad of [null, [], "text", undefined])
      assert.equal(classifyUpdate({ ...base, [key]: bad }), "manual-invalid-json");
  for (const key of ["before", "after"] as const) {
    const input = snapshots();
    input[key].devDependencies = [];
    assert.equal(classifyUpdate(input), "manual-invalid-manifest");
    const missing = snapshots();
    delete missing[key].devDependencies;
    assert.equal(classifyUpdate(missing), "manual-invalid-manifest");
  }
});

test("a manifest without runtime dependencies is still a candidate; adding one is manual", () => {
  const input = snapshots();
  for (const doc of [
    input.before,
    input.after,
    input.beforeLock.packages[""],
    input.afterLock.packages[""],
  ])
    delete doc.dependencies;
  delete input.beforeLock.packages["node_modules/react"];
  delete input.afterLock.packages["node_modules/react"];
  assert.equal(classifyUpdate(input), "patch-candidate-manual-merge");
  const promoted = snapshots();
  promoted.after.dependencies = { "@types/react": "19.3.1" };
  assert.equal(classifyUpdate(promoted), "manual-not-stable-patch");
});

test("a lock entry without integrity or with a malformed one is never a candidate", () => {
  const missing = snapshots();
  delete missing.afterLock.packages["node_modules/@types/react"].integrity;
  assert.equal(classifyUpdate(missing), "manual-package-lock");
  const short = snapshots();
  short.afterLock.packages["node_modules/@types/react"].integrity = "sha512-abc==";
  assert.equal(classifyUpdate(short), "manual-package-lock");
});

test("identity rejects a missing head ref, head sha or base sha without throwing", () => {
  for (const mutate of [
    (input: MutableFixture) => {
      delete input.pr.head.ref;
    },
    (input: MutableFixture) => {
      delete input.pr.head.sha;
    },
    (input: MutableFixture) => {
      delete input.pr.base.sha;
    },
    (input: MutableFixture) => {
      input.pr.head.sha = "A".repeat(40);
    },
    (input: MutableFixture) => {
      input.pr.base.sha = "b".repeat(39);
    },
  ]) {
    const input = metadata();
    mutate(input);
    assert.equal(
      identityReason(input.pr, input.commits, input.files, revision("b")),
      "manual-identity-or-base",
    );
  }
  assert.equal(identityReason(null, [], [], revision("b")), "manual-identity-or-base");
});

test("identity requires every changed file to carry a blob sha and an unrenamed modified status", () => {
  for (const mutate of [
    (file: MutableFixture) => {
      delete file.sha;
    },
    (file: MutableFixture) => {
      file.status = "renamed";
    },
    (file: MutableFixture) => {
      file.previous_filename = "old.json";
    },
  ]) {
    const input = metadata();
    mutate(input.files[0]);
    assert.equal(
      identityReason(input.pr, input.commits, input.files, revision("b")),
      "manual-file-scope",
    );
  }
});
