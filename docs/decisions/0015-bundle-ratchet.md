---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Per-route JavaScript bundle ratchet that can only go down

## Context and problem statement

The audit (F1) found heavy first-load JavaScript with no gate. A fixed budget set from a wish would be ignored or immediately red.

## Decision drivers

- Block regressions today without blocking the current state.
- Make the goal explicit and measurable per route.
- Keep numbers reproducible from a build.

## Considered options

- A single global size limit.
- Lighthouse only.
- Per-route measured gzip sizes with a slack, plus a separate target, recorded by a tool after a build.

## Decision outcome

Chosen option: `ratchets/bundle.json` stores `measuredKiB` per route (gzip of the scripts each prerendered route loads, recorded by `node tools/bundle-attribution.ts --write-ratchet`), a `slackKiB`, and `targetsKiB` as the goal. Mode `warn` reports routes above target; mode `enforce` fails them. The recorded value is only ever lowered.

### Consequences

- Good: A regression beyond slack fails the budget test.
- Good: The path to the target is visible in one file.
- Bad: Numbers depend on the CI build configuration (the assistant routes use the enabled build).
- Bad: While in `warn`, targets are not blocking; see [ADR 0017](0017-ratchet-warn-age-policy.md).

### Confirmation

`tests/integration/budget.test.ts` (run by `npm run test:budget`) measures the real `.next` output with `checkRatchet` from `tools/bundle-attribution.ts`; `tests/unit/bundle-attribution.test.ts` pins the measuring logic; `tools/scorecard.ts --ratchets-only` (`npm run test:ratchets`) validates ratchet files.

## More information

Related: [ADR 0016](0016-coverage-and-mutation-gates.md).
