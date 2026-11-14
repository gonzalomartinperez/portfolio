---
name: implement-task
description: Use when taking a ready roadmap item, issue or approved spec through the per-PR pipeline (worktree, focused code, tests, local verification, PR with evidence, review chain). Not for planning-only or review-only requests, release verification, or dependency upgrades.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Implement Task

Authority: an explicit implementation request covers its stated scope. Commits, pushes and PRs need
authorization in the task; merges follow `docs/how-to/develop.md#protected-integration-flow`.

## Checklist

- [ ] Task ID, acceptance criteria and allowed files known (ask only if a missing decision changes scope).
- [ ] Dedicated worktree and standard task branch from fresh `origin/develop`.
- [ ] Smallest vertical slice implemented; module contract respected.
- [ ] Local verification green on the final source state; evidence recorded.
- [ ] PR body filled from `.github/PULL_REQUEST_TEMPLATE.md`; review chain answered.

## Steps

1. Read `AGENTS.md`, `docs/how-to/develop.md` and the spec or task row. Run `git status` and preserve
   concurrent changes.
2. Create the lane: `git fetch origin && git worktree add ../wt/portfolio-<slug> -b <type>/<milestone>-<slug> origin/develop`,
   then `npm ci` inside it (never share `node_modules`). Types: feat, fix, chore, docs, refactor, perf, test, ci, build, revert.
3. Implement. Server Components by default, narrow client boundaries, validated input, no secrets in
   props or public env. Choose ownership with the
   [module contract](../../../docs/architecture/overview.md#source-module-contract); do not import the whole
   bilingual content registry into client code. Follow [code quality](../../../docs/reference/code-quality.md).
   Reuse owned primitives in `src/shared/ui/`. Copy and assets follow
   [editorial guidelines](../../../docs/reference/editorial-guidelines.md) and
   [public content](../../../docs/reference/public-content.md); EN and ES change together.
4. Add tests with the change (a regression test that fails first for fixes). Classify by what it runs:
   `tests/unit`, `tests/browser`, `tests/integration`, `tests/rollout`.
5. Verify (see loop). Select browser, locale, viewport and motion cases from
   [task-specific QA](../../../docs/how-to/develop.md#task-specific-qa).
6. Secrets and public data: follow the [redacted procedure](references/secret-review.md); run
   `npm run test:secrets`. Never echo a suspected value.
7. When authorized: stage explicit paths, `git diff --cached`, commit as `type(scope): summary (PF-Mx-y)`
   with real validation in the body. Push the task branch and open the PR into `develop` only on request.
8. Review chain before merge: independent reviewer agent (see `review-change`), Codex second opinion
   for non-trivial changes (reproduce each finding), architecture review for structural changes.
9. Feature flags stay off: assistant (`ASSISTANT_ENABLED`) and analytics remain disabled unless the
   task authorizes activation; verify the disabled state with `npm run test:assistant-disabled`.

## Verify, fix, re-verify

Run in order and repeat from the first failure until all pass on the same source state:

```bash
npm run test:architecture
npx biome check <changed files>
npm run typecheck
npx vitest run <affected tests>
npm run check          # full quality gate, build and budgets
git diff --check
```

A failing check means fix the cause (never relax a gate, retry, ratchet or baseline), then rerun from
that check. Record any check that could not run and why.

## Output template

```text
Task: PF-Mx-y  Branch: <name>  Base: <sha>  Result: <sha>
Changed: <files>
Checks: <exact command> -> pass/fail (counts)
Acceptance: <criterion> -> met | partly | not met (reason)
Not verified: <items>   Risks: <items>   Confidence: high|medium|low
```
