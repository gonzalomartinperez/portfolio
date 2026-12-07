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

`tests/unit/scorecard.test.ts` covers `warnAgeFindings` (missing or invalid date, on-deadline and past-deadline cases); `npm run test:ratchets` (`node tools/scorecard.ts --ratchets-only`) runs it against `ratchets/*.json`.

## More information

Related: [ADR 0015](0015-bundle-ratchet.md).
