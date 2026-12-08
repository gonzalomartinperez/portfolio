---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# A ratchet may stay in warn mode for at most 14 days by default

## Context and problem statement

New gates start in `warn` mode so they can be introduced against a non-compliant baseline. Without a deadline, `warn` becomes permanent and the gate never bites.

## Decision drivers

- Allow gradual rollout of a gate.
- Make forgotten warn-mode gates fail loudly.
- Keep the rule machine-checked, not remembered.

## Considered options

- No deadline.
- A calendar reminder or issue.
- A required `warnSince` date per warn-mode ratchet, checked against a deadline in the scorecard tool.

## Decision outcome

Chosen option: every ratchet file in mode `warn` carries an ISO `warnSince`; `warnAgeFindings` in `tools/scorecard.ts` fails when today is later than `warnSince` plus `enforceAfterDays` (default `DEFAULT_WARN_DAYS = 14`). The fix is to switch to `enforce` or remove the gate; a changed `warnSince` is allowed only when the mode changes.

### Consequences

- Good: A stale warn gate turns CI red on a known date.
- Good: The deadline is visible in the ratchet file.
- Bad: A noisy gate that cannot yet enforce forces an explicit, recorded extension through `enforceAfterDays`.

### Confirmation

`tests/unit/scorecard.test.ts` covers `warnAgeFindings` (missing or invalid date, on-deadline and past-deadline cases, extensions and advisory targets) and runs the tool on the real `ratchets/` at fixed clocks (passes on 2026-12-20 and 2027-01-31, fails on 2027-02-01); `npm run test:ratchets` (`node tools/scorecard.ts --ratchets-only`) runs it against `ratchets/*.json`.

## Amendment 2026-12-08

Owner decision D-1207-5 (`docs/master-plan/owner-decisions.md`): gates that are met are enforced on 2026-12-19; ceilings only tighten and are never raised without run IDs and medians; the 90 and 110 KiB initial JS targets stay targets while the ceilings are enforced.

Two mechanisms, both checked by `warnAgeFindings` and both requiring a non-empty `reason` and an `adr` such as `ADR 0017` in the ratchet file:

- `targetsMode: "advisory"` (valid only with `mode: "enforce"`): `ratchets/bundle.json` is now `enforce`. `checkRatchet` in `tools/bundle-attribution.ts` fails every route above its ceiling plus slack (enforced by `tests/integration/budget.test.ts`, run by the `performance` job of `ci.yml` and by `nightly.yml`), while routes above the 90 and 110 KiB targets are only reported. No ceiling changed.
- A recorded `enforceAfterDays` extension for the gates that cannot be enforced yet. The window runs from `warnSince` 2026-12-05 for 57 days, to 2027-01-31 (after the M7 release and the first CI baselines). The rule fails on 2027-02-01 unless the gate is enforced, removed or extended again by a new amendment.

| Ratchet | Why it cannot be enforced earlier | Gate that lifts it |
| --- | --- | --- |
| `lighthouse.json` | The baseline is `local-provisional` (2026-11-14, loaded host; only `/` and `/cv` have one). Budget misses would fail on numbers that are not CI-representative. The per-PR lane runs only `/` in the no3d lane. | A nightly re-records the baseline with `--update --source ci-nightly`; nightly workflows reach `main` with the M7 release. |
| `fluidity.json` | `baseline.source` is `none` and `measured` is empty, so nothing can regress and enforcing would fail every scenario. The only lane is the nightly fluidity job, advisory (`continue-on-error`). | First green nightly, recorded with `tools/fluidity-budget.ts record` (PF-M2-11). |
| `widget.json` | The panel chunk, INP and LoAF do not exist until PF-M5-W; `tools/widget-gates.ts` prints "not measured" and no workflow runs it. | PF-M5-W records the real budgets. |

## More information

Related: [ADR 0015](0015-bundle-ratchet.md).
