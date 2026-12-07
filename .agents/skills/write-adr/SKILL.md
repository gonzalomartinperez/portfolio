---
name: write-adr
description: Use when a decision needs recording as an architecture decision record (MADR 4) under docs/decisions and linking from the docs it affects. Not for specs of a feature (use specify-feature), changelog entries, or restating an existing decision.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Write ADR

Record decisions the owner or task actually made; never invent a decision, option or evidence.
Existing ADRs are `docs/decisions/*.md`.

## Checklist

- [ ] Decision, drivers and at least two real options stated by the task or owner decision ID.
- [ ] File `docs/decisions/NNNN-<lowercase-kebab-title>.md`; no duplicate of an existing ADR.
- [ ] MADR 4 sections present; status and date set.
- [ ] Linked from the doc that depends on it.
- [ ] `npm run test:spelling` and `npx biome check` pass.

## Steps

1. `ls docs/decisions` and `grep -rln "<topic>" docs/decisions docs/master-plan/owner-decisions.md`; supersede instead of duplicating.
2. Copy the heading order of an existing ADR, such as
   [release automation](../../../docs/decisions/0013-release-automation.md), and use MADR 4 sections:
   front matter with `status` (proposed | accepted | superseded by ...) and `date`, then `# <Title>`, `## Context and problem statement`,
   `## Decision drivers`, `## Considered options`, `## Decision outcome` (chosen option and why),
   `## Consequences` (good and bad), `## Confirmation` (how compliance is checked, a test or command).
3. Cite the task ID or owner decision (`OD-nn`, `PF-D..`) and evidence with dates; no private data.
4. Link the ADR from the affected doc (`docs/architecture/overview.md`, `docs/how-to/develop.md` or the spec) with a relative path.
5. Mark a replaced ADR `superseded by` and link both ways.

## Verify, fix, re-verify

Run `npm run test:spelling` and check that every
relative link resolves (`ls <path>`). Fix and rerun until clean. Add new technical words to
`config/cspell-words.txt`.

## Output template

```text
ADR: docs/decisions/<name>.md  Status: <status>  Decision: <one line>
Options considered: <list>   Linked from: <files>
Confirmation: <test or command>   Checks: spelling pass|fail
```
