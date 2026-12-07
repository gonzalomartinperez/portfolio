---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Coverage floors, diff coverage and a scoped mutation gate

## Context and problem statement

Whole-repository coverage is low and unevenly distributed, and a full mutation run takes hours on the shared host. A single high floor would be unreachable; no gate would let quality erode (PF-M2-3, PF-M2-4).

## Decision drivers

- Never let coverage fall, even before it is high.
- New code must be tested to a firm standard.
- Mutation testing must be affordable and focused on logic that matters.

## Considered options

- One global coverage target.
- Diff coverage only.
- Whole-scope floors that only rise, an 85 percent diff-coverage gate, and mutation limited to pure-logic modules.

## Decision outcome

Chosen option: three gates. `ratchets/coverage.json` holds floors (floor of measured value, raised only upward) enforced by `tools/coverage-gate.ts`; the same tool requires `DIFF_COVERAGE_MIN = 85` percent of changed executable lines; `stryker.config.json` mutates only domain, application, motion state and `tools` policy modules with `break` at 60.

### Consequences

- Good: Regressions fail fast; new code is held to 85 percent.
- Good: Mutation scope stays small enough to run on changed files per PR.
- Bad: The initial floors are low (about 36 percent lines) and rise slowly.
- Bad: UI glue is not mutated, so mutation says nothing about it.

### Confirmation

`tests/unit/coverage-gate.test.ts` pins the floor and diff logic, `tests/unit/mutation-scope.test.ts` pins the changed-file mutation selection, and `npm run test:coverage` followed by `node tools/coverage-gate.ts` runs in CI. `ratchets/mutation.json` records the mutation baseline read by `tools/scorecard.ts`.

## More information

Related: [ADR 0010](0010-test-runner-vitest.md), [ADR 0017](0017-ratchet-warn-age-policy.md).
