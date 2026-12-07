---
name: verify-release
description: Use when verifying a release candidate on develop or main, preparing the version-bump PR (VERSION, CHANGELOG), or checking a published tag and deployment. Not for per-PR delivery (use implement-task), standalone diff reviews, or publishing without explicit authorization.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Verify Release

Release flow is OD-78 ([ADR](../../../docs/decisions/0013-release-automation.md)): a version-bump PR on `develop`,
then a release PR `develop` -> `main`; `.github/workflows/release.yml` tags `vX.Y.Z` and publishes the
GitHub Release from the CHANGELOG section when `main` is pushed. Only `develop` may open that PR.
Never push to `main`, force-push, bypass checks or merge without explicit authorization.

## Checklist

- [ ] Candidate SHA recorded; required checks belong to that exact head.
- [ ] `VERSION` is `X.Y.Z`, equals `package.json` and lock metadata, and is above the latest tag.
- [ ] `CHANGELOG.md` has a dated, non-empty `## [X.Y.Z]` section; Unreleased is emptied into it.
- [ ] Accepted requests reconciled against the release ledger; excluded items marked.
- [ ] Secret and public-content review done; hosting and rollout flags unchanged.

## Steps

1. Inspect state: `git fetch origin && git log --oneline origin/main..origin/develop`, `git status`.
2. Check the version contract: `npx vitest run tests/unit/release.test.ts`.
3. Run the full gate on the candidate in a clean worktree: `npm ci && npm run check`.
4. Public data: `npm run test:secrets`, `npm run test:identity`, `npm run test:documents`,
   `npm run cv:sync:check`; follow the [redacted procedure](../implement-task/references/secret-review.md)
   for history or build output. Editorial and CV outputs follow
   [public content](../../../docs/reference/public-content.md).
5. Runtime claims: `npm run build`, `npm run test:budget`, `npm run test:rendered`, and
   `npm run test:smoke` against an owned local production server. The built
   `src/app/build-info.json` must carry the candidate SHA; compare it with the PR head.
6. Rollout defaults: `npm run test:assistant-disabled` confirms the assistant launcher is absent and
   both assistant routes return 404; analytics stays independently off.
7. PR state (read-only): `gh pr checks <n>` and `gh pr view <n> --json headRefOid,mergeStateStatus`.
   Compare the checked SHA with the current head; verify every required job including browser groups,
   hosting compatibility and `ci-gate`. A green earlier run or another repository does not count.
8. After a merge to `main`, confirm `release.yml` produced the tag and release
   (`gh release view vX.Y.Z`). Record Hostinger's deployed source and live HTTP checks separately from CI.

## Verify, fix, re-verify

Fix failures on a task branch and re-enter through a PR; never patch `main`. After every fix rerun
steps 2-7 on the new head. A push can briefly show the previous run: wait for the new SHA.

## Output template

```text
Release: vX.Y.Z  Candidate: <sha>  PR: #<n>
Version contract: pass|fail   CHANGELOG section: present|missing
Gates: <command> -> pass/fail   Required jobs on head: all green|<list>
Public data: secrets <result>, CV/identity <result>   Rollout flags: assistant off, analytics off
Deployed/live: <not verified | evidence>   Open items: <list>   Confidence: high|medium|low
```
