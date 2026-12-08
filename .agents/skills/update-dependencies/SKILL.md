---
name: update-dependencies
description: Use when handling the single weekly grouped Dependabot PR on develop, or evaluating a requested upgrade; read changelogs, fix breakages on the same branch, keep CI green. Not for ordinary feature work, opening a second dependency PR, or merging automated PRs without authority.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Update Dependencies

Policy: one weekly grouped PR per repository ([ADR](../../../docs/decisions/0014-dependabot-weekly-group.md),
[manual review](../../../docs/how-to/handle-the-weekly-dependency-pr.md)). Metadata assessment and the `dependencies` label
never authorize a merge. Never open a second PR, use `--force`, `--legacy-peer-deps` or ignore errors.

## Checklist

- [ ] Evaluation only, or authorized changes? Stated.
- [ ] Each bump's changelog, engines, peers and advisories read from official sources.
- [ ] Breakages fixed on the Dependabot branch; versions stay exact-pinned.
- [ ] Both lockfiles consistent; Next and `@next/swc-wasm-nodejs` aligned.
- [ ] Required CI green on the current head; remaining advisories explained.

## Steps

1. Read `AGENTS.md`, `package.json`, `.nvmrc`, and `gh pr list --search "dependencies in:title" --state open`.
2. Inspect the group: `gh pr diff <n> --name-only` and per package changelog links in the PR body.
3. Runtime, compiler, Playwright or browser changes: follow the
   [compatibility procedure](references/compatibility.md) (coupled files, hosting contract, evidence).
4. Check out the PR branch in its own worktree, then `npm ci`.
5. Inspect: `npm ls --all`, `npm audit`, `npm run test:dependency-policy`.
6. Run `npm run check`. Fix breakages with minimal commits on the same branch; refresh owned shadcn
   source only after reading upstream changes and keeping local accessibility adaptations.
7. Contract tooling has its own manifest: `npm run contract:generate`, then inspect drift in
   `contracts/assistant-api/`.
8. Majors or prereleases: recommend separately with evidence, never adopt a latest tag blindly.
9. Record adopted or deferred majors and why in the PR; the owner merges.

## Verify, fix, re-verify

After each fix push, wait for CI on the new head (`gh pr checks <n>`), not the previous run. If a
required job fails, read the first failure, reproduce locally, fix on the branch and re-verify. A local
pass never replaces a required clean CI result; keep the failing diagnostics when isolating.

## Output template

```text
PR: #<n> head <sha>   Mode: evaluation | applied
Bump: <pkg> a -> b | support: <evidence> | decision: adopt | defer (reason)
Fixes on branch: <commits>   Checks: <command> -> result   CI on head: <state>
Advisories left: <ids, reason>   Confidence: high|medium|low
```
