---
name: review-change
description: Use when reviewing a portfolio diff for concrete correctness, security, accessibility, and maintainability issues; stay read-only unless fixes are explicitly requested. Not for defect diagnosis or delivery preparation.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Review Change

1. Read AGENTS.md, the relevant spec, and the actual diff against the requested base. Inspect callers and tests before concluding a behavior is wrong.
2. Prioritize broken acceptance criteria, server/client data leaks, unsafe input handling, inaccessible interactions, and observable regressions.
   For design-system changes, inspect semantic token mapping in both themes,
   link/button roles, native no-JavaScript disclosures and actual mobile wrapping.
   Reuse of a shadcn primitive is not evidence that its composed usage is accessible.
   For public content, use [editorial guidelines](../../../docs/reference/editorial-guidelines.md)
   to check claim scope and locale consistency; compare affected CV and PDF outputs
   through the [public-content contract](../../../docs/reference/public-content.md). Distinguish
   a factual divergence from a stylistic preference.
3. For moved modules or new imports, inspect the actual transitive graph with
   `npm run test:architecture` and the [module contract](../../../docs/architecture/overview.md#source-module-contract).
   Review dynamic imports, re-exports and type dependencies, not just static imports
   in the entry file. The guard does not certify third-party internals or arbitrary
   runtime behavior. Changes to its policy need meaningful rejected-code fixtures
   alongside valid cases; a green current source tree alone cannot prove enforcement.
   Check whether new abstractions and dependencies solve an existing need. Do not demand complexity as a style preference or restate automated formatting findings.
   Use [the shared code-quality standard](../../../docs/reference/code-quality.md) to review
   readability and comments. Distinguish missing rationale or misleading contracts
   from optional wording preferences; do not request blanket comment removal.
4. For secret-exposure review, follow the [redacted Git and build procedure](../prepare-delivery/references/secret-review.md).
   Review the tracked source and the declared history range, not local environment
   files or provider accounts. Keep detection evidence separate from remediation
   and credential rotation; a review-only task authorizes neither.
   Run safe checks where useful without editing tracked files. Separate verified findings from hypotheses and testing gaps.
   Review the applicable [QA matrix](../../../docs/how-to/develop.md#task-specific-qa)
   cases; passing one locale or viewport does not establish the others.
5. Report each actionable finding with severity, file and line, a concrete trigger, impact, and a focused suggested correction.
   For privacy or metrics, compare payloads and public notices with actual gates,
   session/storage behavior and the versioned contract. Do not claim anonymity,
   provider retention, legal compliance or unique-visitor counts from implementation
   labels. Keyboard evidence requires key actions, not only programmatic selection.
6. When no defects are found, say so and state review coverage and remaining risks. Do not implement, stage, commit, approve a release, or publish as part of a review-only request.
