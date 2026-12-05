---
name: debug-issue
description: Use when reproducing and diagnosing portfolio failures, regressions, hydration errors, failing tests or build issues; fix only when requested, with a regression test. Not for general diff reviews, unsolicited fixes, or performance or accessibility route audits.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 2.0.0
---

# Debug Issue

First decide whether the request authorizes diagnosis only or a fix. Never read `.env*`, dump
environment or provider logs, install dependencies to "see if it helps", or kill processes you did not start.

## Checklist

- [ ] Expected behavior, exact reproduction, runtime versions and recent changes written down.
- [ ] Failure reproduced (or the inability stated) before any change.
- [ ] Root cause supported by evidence; hypotheses labeled.
- [ ] Authorized fix has a regression test that fails first.
- [ ] Report separates cause, evidence, correction and uncertainty.

## Steps

1. Capture: locale, theme, viewport, motion preference, browser engine, `node -v` against `.nvmrc`,
   `git log --oneline -10 -- <path>`.
2. Reproduce with the smallest case: `npx vitest run <file>`, or
   `npx playwright test <spec> --project=desktop` against a production build
   (`npm run build`, then `BROWSER_TEST_PORT=<free port> npx playwright test ...`).
3. Minimise, list competing hypotheses, run the cheapest read-only experiment that separates them.
4. Playbook, hydration: compare server HTML with the first client render; suspect locale or theme read
   before mount, `Date`/`Math.random` in render, browser-only APIs in Server Components. Theme is applied by a pre-paint script.
5. Playbook, build failure: name the phase (install, config, compile, types, runtime) and OS or
   glibc constraint; read [deployment](../../../docs/how-to/deploy-hostinger.md) before touching the Hostinger build.
   A warning followed by successful WASM compilation is not a failed native compiler.
6. Playbook, architecture guard failure: follow the reported path with `npm run test:architecture`;
   decide which module owns the behavior; keep a minimal failing fixture; never exempt a feature.
7. Playbook, stale CV download: compare the rendered hash-versioned link and response bytes with the manifest.
8. Credential suspicion: use the [redacted procedure](../implement-task/references/secret-review.md).
9. Fix (only if authorized): add the failing regression test, change the cause, keep comments to
   verified rationale ([code quality](../../../docs/reference/code-quality.md)).

## Verify, fix, re-verify

Rerun the reproduction: it must pass after the fix and fail without it. Then run the affected tests and
`npm run check`. If the failure persists, return to step 3 with the new evidence; stop when more action
needs a destructive reset, a new account or wider scope.

## Output template

```text
Symptom: <what, where, conditions>   Reproduction: <command or steps> -> <observed>
Cause: <verified | hypothesis> with evidence <file:line, log line>
Fix: <none (diagnosis only) | change + regression test>
Checks: <command> -> result   Unresolved: <items>   Confidence: high|medium|low
```
