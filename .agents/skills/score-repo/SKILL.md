---
name: score-repo
description: Use when running the repository scorecard, comparing measurements with the committed ratchets, or producing the developer, designer and recruiter evidence pack. Not for fixing the regressions it finds, loosening a ratchet, or one-off performance or accessibility audits.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Score Repo

Ratchets only move toward better values, and only by a reviewed PR with measurements. Never edit a
`ratchets/*.json` value, tolerance or warn deadline to make a check pass.

## Checklist

- [ ] Source SHA and runtime recorded.
- [ ] Missing artifacts reported as missing, never as passing.
- [ ] Every axis compared against its ratchet in `ratchets/`.
- [ ] Three lenses (developer, designer, recruiter) each have cited evidence.
- [ ] Gates still in warn mode listed with their deadlines.

## Steps

1. `git rev-parse HEAD && node -v`, then read [scorecard](../../../docs/master-plan/scorecard.md)
   (axes, lenses, ratchet rules) and `ratchets/scorecard.json`.
2. Ratchets only: `npm run test:ratchets` (reads `ratchets/*.json`, fails on regression or overdue warn).
3. Full scorecard: `npm run scorecard` writes `.artifacts/scorecard/scorecard.json`; nightly artifacts
   (coverage, mutation, lighthouse, fluidity, a11y, flake, bundle) are optional inputs described in the header of
   `tools/scorecard.ts`.
4. Local evidence per axis when artifacts are absent: `npm run test:coverage`, `npm run test:mutation:changed`,
   `npm run test:budget` (after `npm run build`), `npm run test:quarantine`.
5. Lenses: developer from CI, coverage, mutation, architecture; designer from visual and fluidity
   evidence and `designer-evaluator` scores; recruiter from the rendered site and copy. See
   [rubrics](../../../docs/master-plan/rubrics.md).
6. List every regression with the ratchet file, key, old and new value.

## Verify, fix, re-verify

A regression is fixed in code or the measurement is repeated to show noise (same lane, same conditions);
rerun `npm run test:ratchets` after each fix. Improvements that should tighten a ratchet are proposed in
a separate PR with the new measurements.

## Output template

```text
SHA: <sha>  Runtime: <node>  Date: <date>
Axis | Measured | Ratchet | Status (pass/regress/missing)
Warn-mode gates: <gate - deadline>
Developer: <evidence>   Designer: <evidence>   Recruiter: <evidence>
Regressions: <file:key old -> new>   Missing inputs: <list>   Confidence: high|medium|low
```
