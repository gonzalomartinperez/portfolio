---
name: review-change
description: Use when independently reviewing a diff or PR for concrete correctness, security, accessibility, test and standards issues; stays read-only and reproduces every finding. Not for diagnosing a failure (use debug-issue), auditing a whole route (use audit-accessibility or audit-visual), or preparing a release.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Review Change

Read-only: do not edit, stage, commit, approve a release or publish. Review from the diff, spec and
repository, never from the implementer's narrative.

## Checklist

- [ ] Base and head SHAs recorded; the actual diff read, plus callers and tests it touches.
- [ ] Every finding reproduced or marked as hypothesis.
- [ ] Lenses applied: correctness, security and privacy, accessibility, tests, architecture, content.
- [ ] UI change has rendered evidence (screenshots, both themes) or the gap is stated.
- [ ] Blockers separated from suggestions; nothing speculative or formatting-only.

## Steps

1. `git fetch origin && git diff --stat origin/develop...HEAD` then read the full diff and `AGENTS.md`.
2. Correctness: acceptance criteria, server and client data leaks, unsafe input, edge states.
3. Architecture: `npm run test:architecture`; inspect dynamic imports, re-exports and type imports
   against the [module contract](../../../docs/architecture/overview.md#source-module-contract). Policy changes
   need rejected-code fixtures; a green tree alone does not prove enforcement.
4. Accessibility: semantic roles, keyboard actions (not only programmatic focus), both themes, narrow
   wrapping, native no-JavaScript disclosures. For UI, ask the `designer-evaluator` agent for
   P1-P6 scores from screenshots at 320-1920 px.
5. Content and privacy: [editorial guidelines](../../../docs/reference/editorial-guidelines.md), EN and ES parity,
   claims against [public content](../../../docs/reference/public-content.md); analytics payloads against the
   versioned contract. No claim of anonymity or compliance from labels.
6. Secrets: [redacted procedure](../implement-task/references/secret-review.md); never print values.
7. Standards: [code quality](../../../docs/reference/code-quality.md). Do not demand abstractions or repeat what CI formats.
8. Reproduce: run the smallest safe command or test that shows each defect, for example
   `npx vitest run <file>`; keep tracked files unchanged (`git status` clean afterwards).
9. Record the review in the PR as an independent-reviewer entry; a Codex second opinion is advisory.

## Verify, fix, re-verify

For each finding, write the trigger and observe it. If it does not reproduce, downgrade it to a
hypothesis or drop it. When the author pushes fixes, re-review only the delta, rerun the reproducing
command and close findings with evidence.

## Output template

```text
Scope: <base>...<head>   Coverage: <files, commands run>
Blockers:
- [severity] path:line - trigger -> impact -> suggested fix (reproduced: <command/result>)
Suggestions: <list>   Hypotheses/testing gaps: <list>
Verdict: no defects found | blockers present   Confidence: high|medium|low
```
