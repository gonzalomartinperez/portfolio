# Progress log

Milestone log for the master refactor of `portfolio`. The milestone table and current state change only at milestones (safe points) by a PR to `develop`; the "In-flight tasks" section changes on every task merge; a drift check compares the nine-row table below with the other repos. A milestone is reached only when `develop` is green on the full `release` CI profile, no refactor PR is left half-done, this file is updated, and the annotated tag `checkpoint/M<n>` is pushed on `develop`.

## Current state

| Field | Value |
|---|---|
| Milestone | **M0** Plans merged (`checkpoint/M0` on `a8d70a5`); **M1** Foundation: every task merged or parked, awaiting `checkpoint/M1`; **M2** Quality net: every task implemented, reviewed and integrated locally as the `m2-stack/01..17` chain, **not pushed or merged** (the repository's `.claude/settings.json` asks before `git push` and `gh pr merge`, and the headless M2 session could not answer; see the M2 lead report) |
| Date | 2026-11-14 |
| `develop` SHA at M0 | `a8d70a5b2c18e71867710809572cb7835b7cd8fc` (plan merge, PR #224; baseline was `0a1ff56`) |
| `main` SHA | `19954ee3ead969b69421dd912a20210d2f363094` (untouched until M7; same content as `develop` at baseline) |
| Next item | Push the `m2-stack/*` chain and open one PR per step in order (01 is PR #246, green); merge each with green `ci-gate`; then dispatch `visual-baselines.yml` and commit the PNGs, and re-record the Lighthouse, fluidity, mutation and coverage baselines from the first nightly; then M3 from PF-M3-1 |
| Known issues | M2 work is local only (merge block above); CI has not run any M2 job. Re-baselines from CI are due before 2026-11-28: `ratchets/lighthouse.json` and `ratchets/widget.json` (warn mode since 2026-11-14) fail `test:ratchets` from 2026-11-29 if left in warn mode. Branch coverage over src+content+tools is 45.15% against the plan floor of 75 (recorded as a deviation; UI code is covered by Playwright). Visual baselines are not committed (pinned container, one CI dispatch). Forced hero tiers for the GPU proxy lane wait for hero v2. The skip link stays off-screen when focused (expected-failure test; fix in PF-M3-6). Steps 06-12 of the chain fail `test:spelling` on their own (the word `iphone` lands in step 13). M1 items unchanged: Node 26 binary does not start on glibc 2.28 (PF-D19); scheduled workflows go live from `main` at M7 |
| Pending owner decisions | Owner inputs only (identical in README and RESUME): 1. PF-D26 and PF-D29, the approved list of publishable measured results and case-study details (before M5) and approval of the final copy at PF-M6-5; 2. MV, VPS purchase and activation authorization (after M6). All other decisions resolved by delegation (README) |

## In-flight tasks

Updated by each task PR on merge (task ID, branch, PR, merge SHA, state). Roadmap rows hold the authoritative `todo` / `in-progress` / `done (PR #, SHA)` status; this table is the human view and is reconciled with the RESUME command in [roadmap.md](roadmap.md) (`git log origin/develop --oneline --grep 'PF-M'` and `gh pr list --state all --search 'PF-M in:title'`).

| Task ID | Branch | PR | Merge SHA | State |
|---|---|---|---|---|
| PF-M0-1 | `docs/master-plan-2026-11` | #224 | `a8d70a5` | done |
| PF-M0-2 | `docs/master-plan-2026-11` | #224 | `a8d70a5` | done (resolutions recorded in the README with the plan) |
| M1 carry-over | `fix/m1-dependabot-grouped-branches` | #235 | `acf5e83` | done (grouped Dependabot branch accepted by the route checks) |
| M1 carry-over | `docs/m1-plan-sync` | #236 | `81b74a0` | done (M0 rows, README template resync; OD-75 wording verified) |
| PF-M1-8 | `ci/m1-node-26` | #237 | `c8afecd` | done; PF-D19 result: Node 26.13.1 exits 127 at startup on the glibc 2.28 hosting image (run 43549138744), code compatibility job green on ubuntu-24.04 |
| PF-M1-7 | `build/m1-devcontainer` | #238 | `5a6135e` | done; fresh-container build not run locally (disk floor), `npm run setup` and the AGENTS/README command test verified |
| PF-M1-1 | `chore/m1-standards-lock` | #239 | `eebdce6` | done (engineering-standards v1.0.0, `standards.lock`, private vulnerability reporting enabled) |
| PF-M1-3 | `ci/m1-dependabot-weekly` | #240 | `9fabaac` | done (standard weekly group, guard, vuln-daily, drift; ADR `docs/adr/dependabot-weekly-group.md`; Monday observation 2026-11-16) |
| PF-M1-2 | `ci/m1-classify-ci-gate`, `ci/m1-drop-required-alias` | #241, #242 | `fcb7ba7`, `d3e287f` | in-progress: classify, profiles, `ci-gate` and rulesets (`ci-gate` the only required check) done; duration budgets pending |
| PF-M1-5 | `chore/m1-agent-harness` | #243 | `0518de5` | done (`check-skills` green, hook denial tests); `agent-review.yml` parked (needs paid model API keys, owner) |
| PF-M1-4 | `ci/m1-hardening` | #244 | `8a673ee` | done (security set, harden-runner audit, CodeQL default setup, Scorecard baseline 6.4 in `ratchets/ossf-scorecard.json`) |
| PF-M1-6 | - | - | - | parked: release-please needs an owner-provided GitHub App token (or the Actions PR-creation setting) and the E5 sandbox validation (standards ADR 0003) |
| PF-M1-6 | `ci/m1-release-automation` | #246 | - | green `ci-gate`, awaiting merge (OD-78 pattern) |
| PF-M1-2 (lane) | `ci/m1-pr-browser-lane` | - | - | local `m2-stack/02`; PR lane of 16 journeys x desktop + iPhone WebKit; duration sample needs CI |
| PF-M2-1 | `chore/m2-runner-spike` | - | - | local `m2-stack/03`; ADR 0010: Vitest 5 + Stryker vitest-runner, no TS checker until TS 7.1 |
| PF-M2-2 | `test/m2-vitest-conversion` | - | - | local `m2-stack/04`; 45 files on Vitest, 0 `.mjs`, git-free inventory |
| PF-M2-9 | `test/m2-property-tests` | - | - | local `m2-stack/05`; 17 named properties |
| PF-M2-13 | `test/m2-content-seo` | - | - | local `m2-stack/06`; parity, SEO build tests, cspell, facts-sync skeleton |
| PF-M2-10 | `test/m2-security-tests` | - | - | local `m2-stack/07`; headers snapshot, forbidden strings, ZAP nightly |
| PF-M2-14 | `ci/m2-build-info-smoke` | - | - | local `m2-stack/08`; build-info, post-deploy, synthetic smoke |
| PF-M2-7 | `test/m2-lighthouse-gate` | - | - | local `m2-stack/09`; warn mode, provisional local baseline |
| PF-M2-5 | `test/m2-visual-baselines` | - | - | local `m2-stack/10`; 51 snapshots, PNGs need one CI dispatch |
| PF-M2-3 | `test/m2-coverage-gates` | - | - | local `m2-stack/11`; floors at measured 36/45/32/36, diff coverage 85 |
| PF-M2-4 | `test/m2-mutation-gates` | - | - | local `m2-stack/12`; PR changed-file run (8 min), nightly full; subset baseline 91.0 |
| PF-M2-6 | `test/m2-a11y-matrix` | - | - | local `m2-stack/13`; 0 serious/critical, 1 moderate, tab stops 12 (target 6) |
| PF-M2-8 | `test/m2-fluidity` | - | - | local `m2-stack/14`; advisory nightly until first green run |
| PF-M2-W, PF-M2-X | `test/m2-widget-scaffolding` | - | - | local `m2-stack/15`; fixtures, warn gates, expected-failure tests |
| PF-M2-11, -12, -16 | `test/m2-scorecard` | - | - | local `m2-stack/16`; scorecard, flake detector and quarantine, GPU proxy lane |
| PF-M2-15 | `docs/m2-progress` | - | - | local `m2-stack/17`; 19 of 21 axes calibrated, D8 and P5 not converged |

Baselines in `ratchets/*.json` marked `local-provisional`, `local-subset` or `local-partial` are replaced from the first nightly artifacts (runbooks in [testing.md](testing.md)); PF-M2-16 (GPU proxy per release) feeds the hero frame baselines afterwards.

Next task by the RESUME rule: push and merge the local `m2-stack/*` chain in order (step 01 is PR #246); every M2 row is `in-progress` until its PR merges. The M2 lead report is `reports/master-plans-2026-11/runs/M2-portfolio.md` in the workspace.

## Scorecard snapshot (first evaluator run, PF-M2-15, 2026-11-14; rubrics v2 with [calibration notes](rubric-calibration-2026-11.md))

Recorded score = lower of the final calibrated pair; the planner's provisional estimates are kept in `ratchets/scorecard.json` as `provisionalBaseline`.

| Axis | Score | | Axis | Score | | Axis | Score |
|---|---|---|---|---|---|---|---|
| D1 Architecture | 89 | | P1 Visual design | 73 | | R1 First screen | 86 |
| D2 Code quality | 70 | | P2 Interaction | 82 | | R2 Proof | 84 |
| D3 Tests | 70 | | P3 Accessibility | 82 | | R3 Writing | 88 |
| D4 CI/CD | 82 | | P4 Responsive | 76 | | R4 Credibility | 85 |
| D5 Security | 90 | | P5 Theme parity | 85 (not converged) | | R5 Calls to action | 87 |
| D6 Performance | 74 | | P6 Consistency | 88 | | R6 Polish | 84 |
| D7 Observability | 72 | |  |  | | R7 Differentiation | 90 |
| D8 Docs and DX | 84 (not converged) | |  |  | |  |  |

Measured (audit, 2026-11-09): Lighthouse mobile home 35 / LCP 6.2 s, Filomena 39 / 5.8 s, `/cv` 55 / 3.5 s; JS transferred 395-465 KiB; textures 1.37 MB mobile and 2.22 MB desktop on every route. M2 local measurements (2026-11-14, loaded host): Vitest unit suite 548 tests green; coverage over src+content+tools lines 36.12 / branches 45.15 / functions 32.79; Stryker subset (4 domain modules) 91.0; axe `wcag22aa` 0 serious/critical on 35 of 36 route cases, 1 moderate (`/work/filomena` heading-order); tab stops to the primary action 12. Evidence: [audit.md](audit.md) and the M2 lead report.

## Ecosystem status (nine repos, copied from the tracker; update only at milestones)

| Repo | Milestone reached | Date | `develop` SHA (`main` SHA for main-only repos) | Resume pointer |
|---|---|---|---|---|
| portfolio | M0 in progress | 2026-11-09 | `0a1ff56` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| portfolio-assistant-api | planning (M0 pending) | 2026-11-09 | `e749ca7` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| portfolio-backoffice | planning (M0 pending) | 2026-11-09 | `e356b13` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso | planning (M0 pending) | 2026-11-09 | `cbf519c` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso-assistant-api | planning (M0 pending) | 2026-11-09 | `6912579` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso-backoffice | planning (M0 pending) | 2026-11-09 | `4d4fb96` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| vps-ops | planning (M0 pending) | 2026-11-09 | `f52c3e6` (`origin/main`) | `docs/master-plan/RESUME.md` |
| pequeverso-marketing | planning (M0 pending) | 2026-11-09 | `7d26bf4` (`origin/main`) | `docs/master-plan/RESUME.md` |
| dropshipping-ops | planning (M0 pending) | 2026-11-09 | `8ff0283` (`origin/main`) | `docs/master-plan/RESUME.md` |

The ecosystem tracker (`engineering-standards/progress/ecosystem.md`, or `vps-ops` until that repo exists) is the source; SHAs are `git -C <repo> rev-parse origin/<branch>` after `git fetch -q` on 2026-11-09 (`main` for the main-only repos `vps-ops`, `pequeverso-marketing`, `dropshipping-ops`, OD-12).

## Milestone log

| Milestone | Date | `develop` SHA | Scorecard snapshot | What changed | Next item | Known issues | Pending decisions |
|---|---|---|---|---|---|---|---|
| M0 | 2026-11-09 (baseline recorded; closes on merge of the plan PR) | `0a1ff56` | baseline above | Audit measured; plan v2 written; v1 replaced in place | PF-M1-1 | see Current state | see Current state |
