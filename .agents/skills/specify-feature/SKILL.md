---
name: specify-feature
description: Use when scoping or planning portfolio behavior to define a feature specification and delivery plan. Not for implementing or publishing from a planning-only request.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Specify Feature

1. Read AGENTS.md and docs/how-to/develop.md, then inspect only the relevant routes and existing specifications.
2. Find the user outcome, constraints, non-goals, and consequential missing decisions. Ask concise questions only when answers would change the result.
3. For substantive features, use docs/specs/template.md; for a small fix, use the task or issue as the specification. Do not invent professional content or product requirements.
   For content or identity changes, identify the approved source and affected
   outputs using [editorial guidelines](../../../docs/reference/editorial-guidelines.md) and
   [public content](../../../docs/reference/public-content.md), including CV exports when applicable.
4. Write observable acceptance criteria with stable IDs, including relevant keyboard, responsive, loading, and failure behavior.
5. Map the changed behavior to existing modules using the
   [source contract](../../../docs/architecture/overview.md#source-module-contract). Name the
   composition point, pure policy, browser/transport effects and any new public
   entrypoint; do not create layers that have no distinct responsibility. For an
   enforcement change, include an invalid dependency case that must be rejected.
   Compare the simplest viable design with alternatives only where the tradeoff matters. Identify server/client boundaries and justify any new dependency.
6. Plan small vertical slices, map criteria to verification, and identify public-data and deployment risks.
   Use the [task-specific QA matrix](../../../docs/how-to/develop.md#task-specific-qa)
   to cover affected locale, viewport, motion and document states without inventing
   a second CI pipeline or promising device performance before measuring it.
7. Finish with the proposed scope, decisions needed, and next action. A planning-only request stops here; do not implement, commit, or publish implicitly.
