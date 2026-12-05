---
name: specify-feature
description: Use when scoping or planning portfolio behavior to produce a specification with measurable acceptance criteria and a delivery plan. Not for implementing (use implement-task), reviewing a diff, or publishing from a planning-only request.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Specify Feature

Planning only: do not implement, commit or publish. Do not invent profile content, metrics or requirements.

## Checklist

- [ ] User outcome, constraints, non-goals and consequential open decisions stated.
- [ ] Acceptance criteria have stable IDs and a measurable check each.
- [ ] Affected files and modules listed from evidence, not guesses.
- [ ] CI profile and verification commands named.
- [ ] Slices are small and vertical; risks and rollback noted.

## Steps

1. Read `AGENTS.md`, `docs/how-to/develop.md` and the relevant existing specs in `docs/specs/`.
   Check `docs/master-plan/owner-decisions.md` and never contradict it.
2. Ask concise questions only when an answer would change scope.
3. Use `docs/specs/template.md` for substantive work; a small fix can use the issue or task text.
4. Write acceptance criteria that observe behavior: keyboard, responsive, loading, empty and failure
   states, both locales, both themes, reduced motion. Prefer numbers (budgets, counts) over adjectives.
5. Find affected files: `grep -n "<route or feature>" docs/master-plan/file-index.csv`, then
   `grep -rn "<symbol>" src content config tests`. Place changes with the
   [module contract](../../../docs/architecture/overview.md#source-module-contract): composition point, pure
   policy, effects, any new public entry; add an invalid-dependency case for enforcement changes.
6. CI profile: match the paths against `.github/ci-profile.json` (docs, code, harness, ...) and say
   which jobs will run; do not invent a second pipeline.
7. Content or identity work: name the approved source and outputs
   ([editorial](../../../docs/reference/editorial-guidelines.md), [public content](../../../docs/reference/public-content.md)).
8. Map each criterion to a check from [task-specific QA](../../../docs/how-to/develop.md#task-specific-qa)
   and the commands in `package.json`; compare alternatives only where the tradeoff matters.
9. Finish with scope, decisions needed and the next action.

## Verify, fix, re-verify

Reread the spec as a stranger would: every criterion must be testable and traceable to a check, and every
named file must exist (`ls`). Fix gaps and reread until none remain. Check `npm run test:spelling` if the
spec lives under `docs/` outside `master-plan`.

## Output template

```text
Spec: <path or issue>   Outcome: <one sentence>   Non-goals: <list>
AC-1 <criterion> | check: <command or case>
Affected: <files/modules>   CI profile: <profile>   Slices: <1..n>
Risks/rollback: <list>   Decisions needed: <list>   Next action: <one step>
```
