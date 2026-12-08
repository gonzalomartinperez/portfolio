# Service level objectives

[Back to the documentation index](../README.md)

The portfolio is a statically prerendered site served by a Next.js server on managed hosting
([ADR 0009](../decisions/0009-hosting-contract-next-start-node-24.md)). It has no database and no
required backend: the optional assistant is off by default
([ADR 0019](../decisions/0019-assistant-build-time-flag.md)). The objectives below are sized for
that: few, measurable with what exists today, and honest about what is not measured yet.

## Objectives

| Objective | Target | Window | Measured by | Status |
| --- | --- | --- | --- | --- |
| Availability of `/`, `/es`, `/cv`, `/work` and `/build-info.json` | 99.5 percent of probes pass | rolling 30 days | `synthetic-smoke` workflow, `tools/live-smoke.ts` | defined but not measured yet: the workflow has never run (it reaches `main` with the first release); no dashboard yet |
| Time to notice an outage | an issue is open within 90 minutes of the first failure | per incident | three consecutive failed probes at `7,37 * * * *` | enforced by `tools/smoke-incident.ts` |
| Lab LCP, route budget | at most 2.0 s | every nightly run | `ratchets/lighthouse.json` `budgets.lcpMaxMs` | warn mode, provisional baseline |
| Lab CLS | at most 0.05 | every nightly run | `ratchets/lighthouse.json` `budgets.clsMax` | warn mode |
| Lab TBT | at most 200 ms | every nightly run | `ratchets/lighthouse.json` `budgets.tbtMaxMs` | warn mode |
| Field p75 LCP, INP, CLS | at most 2.0 s, 150 ms and 0.05 | rolling 28 days, at least 500 views per grouped route | `web-vital` events (PF-MV-2) | not measured: analytics is default-off and the event is not in the contract yet (PF-M4-9) |

Lab figures say a build stayed inside its allowance, not that real visitors were fast. Field
targets become a ratchet only after the RUM collector exists; until then they are informational and
never gate a merge ([scorecard D6 and D7](../master-plan/scorecard.md)).

## Availability arithmetic

The probe runs every 30 minutes, so 30 days hold about 1,440 probes. A 99.5 percent objective allows
7 failed probes, roughly 3.6 hours of downtime. A single failed probe is noise (redeploys on
Hostinger restart the server); the incident rule needs three in a row.

## Error budget policy

- Under half of the 30-day budget used: normal flow, `develop` to `main` releases as planned.
- Half or more used: the next release must name the cause in its notes and include the fix or the
  mitigation; no feature release to `main` until the cause is understood.
- Budget exhausted: only reliability fixes are promoted to `main` until a full window of 7 days passes
  with no failed probe, and the post-incident note is added to the tracking issue.
- Setup failures of the probe job fail the workflow but never count against the budget: only
  `fail` results recorded by the probe count.

## Incident lifecycle

1. The `probe` job records `pass` or `fail` and never fails because the site failed (one email per
   outage, not per probe).
2. The `report` job keeps the streak in a hidden marker in the single issue labelled
   `synthetic-smoke`. The third consecutive failure reopens the issue and posts one comment with
   the run link; later failures stay silent, and a manual close does not cause a reopen mid-outage.
3. The first passing probe closes the issue with a recovery comment and resets the streak.
4. If the GitHub call fails, the stored state is not advanced, so the next probe retries.

`tests/unit/smoke-incident.test.ts` covers the state machine;
`tests/unit/smoke-incident-lifecycle.test.ts` replays the probe sequences in
`tests/fixtures/smoke-incident-lifecycle.json` against an in-memory issue client and checks that the
workflow runs the same steps.

## Not objectives

No latency SLO for the assistant API, no per-route availability and no paging: this is a showcase
site, and the owner is not on call. Revisit the targets when field data exists.
