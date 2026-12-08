# Progress log

Milestone log for the master refactor of `portfolio`. The milestone table and current state change only at milestones (safe points) by a PR to `develop`; the "In-flight tasks" section changes on every task merge; a drift check compares the nine-row table below with the other repos. A milestone is reached only when `develop` is green on the full `release` CI profile, no refactor PR is left half-done, this file is updated, and the annotated tag `checkpoint/M<n>` is pushed on `develop`.

## Current state

| Field | Value |
|---|---|
| Milestone | **M0** Plans merged (`checkpoint/M0`); **M1** Foundation: every task merged or parked, awaiting `checkpoint/M1`; **M2** Quality net: merged to `develop` (PRs #249 to #255), awaiting `checkpoint/M2`; **M3** Performance and interaction: merged except PF-M3-3 and PF-M3-10 (lanes running), PF-M3-7 parked, PF-M3-15 re-score pending; **M4** starting |
| Date | 2026-12-05 |
| `develop` SHA at M0 | `a8d70a5b2c18e71867710809572cb7835b7cd8fc` (plan merge, PR #224; baseline was `0a1ff56`) |
| `main` SHA | `19954ee3ead969b69421dd912a20210d2f363094` (untouched until M7; same content as `develop` at baseline) |
| Next item | Merge PR #277 (guards, knip) and PR #285 (warn-clock readiness), then PF-M4-3 (split `scene-runtime.ts` and `solar-system-engine.ts`), PF-M4-4 (strict tsconfig, `allowJs` off), PF-M4-5 (token pipeline); the Spanish 404 (PF-M3-7) stays parked: a locale header read through `headers()` makes every route dynamic |
| Known issues | Initial JS is about 158 to 170 KiB gzip per route (`ratchets/bundle.json`) against the 90 (reading) and 110 (home) targets; the framework alone (`react-dom`, `next/client`) is about 120 KiB, and the assistant chat and markdown are already deferred, so the targets are not reachable with app-level changes. Branch coverage is below the plan floor of 75 (recorded deviation; UI code is covered by Playwright). Visual baseline PNGs and the Lighthouse, fluidity, mutation and coverage baselines come from the first CI dispatch and nightly (`local-provisional` values until then); the 14-day warn clock for ratchets started on 2026-12-05; bundle is enforce with advisory 90/110 targets and lighthouse, fluidity and widget carry a recorded extension to 2027-01-31 (ADR 0017 amendment 2026-12-08, D-1207-5). `routes.spec.ts` on iPhone WebKit is a known retry-pass flake (hydration wait to add). Branch policy and Dependency policy workflows exist only on `main` and end in `startup_failure`; removal needs owner authorization or rides in the M7 release PR |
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
| PF-M1-2 | `ci/m1-classify-ci-gate`, `ci/m1-drop-required-alias` | #241, #242 | `fcb7ba7`, `d3e287f` | done except duration budgets: classify, profiles, `ci-gate` and rulesets (`ci-gate` the only required check) done; duration budgets pending |
| PF-M1-5 | `chore/m1-agent-harness` | #243 | `0518de5` | done (`check-skills` green, hook denial tests); `agent-review.yml` parked (needs paid model API keys, owner) |
| PF-M1-4 | `ci/m1-hardening` | #244 | `8a673ee` | done (security set, harden-runner audit, CodeQL default setup, Scorecard baseline 6.4 in `ratchets/ossf-scorecard.json`) |
| PF-M1-6 | `ci/m1-release-automation` | #246 | `eae9558` | done (OD-78 pattern) |
| PF-M1-2 (lane) | `ci/m1-pr-browser-lane` | #248 | - | done (merged to `develop`) |
| PF-M2-1 | `chore/m2-runner-spike` | #249 | - | done (merged to `develop`) |
| PF-M2-2 | `test/m2-vitest-conversion` | #249 | - | done (merged to `develop`) |
| PF-M2-9 | `test/m2-property-tests` | #251 | - | done (merged to `develop`) |
| PF-M2-13 | `test/m2-content-seo` | #253 | - | done (merged to `develop`) |
| PF-M2-10 | `test/m2-security-tests` | #253 | - | done (merged to `develop`) |
| PF-M2-14 | `ci/m2-build-info-smoke` | #253 | - | done (merged to `develop`) |
| PF-M2-7 | `test/m2-lighthouse-gate` | #253 | - | done (merged to `develop`) |
| PF-M2-5 | `test/m2-visual-baselines` | #254 | - | done (merged to `develop`) |
| PF-M2-3 | `test/m2-coverage-gates` | #254 | - | done (merged to `develop`) |
| PF-M2-4 | `test/m2-mutation-gates` | #254 | - | done (merged to `develop`) |
| PF-M2-6 | `test/m2-a11y-matrix` | #254 | - | done (merged to `develop`) |
| PF-M2-8 | `test/m2-fluidity` | #255 | - | done (merged to `develop`) |
| PF-M2-W, PF-M2-X | `test/m2-widget-scaffolding` | #255 | - | done (merged to `develop`) |
| PF-M2-11, -12, -16 | `test/m2-scorecard` | #255 | - | done (merged to `develop`) |
| PF-M2-15 | `docs/m2-progress` | #255 | - | done (merged to `develop`) |
| PF-M3-11, -12, -14 | `docs/m3-docs-skills-static` | #256 | `9530d27` | done |
| PF-M3-5, -8, -13 | `perf/m3-lightbox-images-fonts` | #257 | `bb4a85d` | done |
| PF-M3-1, -4, -6, -9 | `perf/m3-js-motion-shell` | #258 | `6d7c3fe` | done; PF-M3-7 parked (see roadmap) |
| process | `fix/m3-browser-full-lane` | #259 | `7f705bc` | done: PRs that change code, styles or browser tests run the full 8-shard lane |
| PF-M3-2 | `perf/m3-scene-poster-host` | #260 | `249bc9a` | done |
| PF-M3-3, PF-M3-10 | `perf/m3-mobile-first-screen`, `fix/m3-light-mode-contrast` | - | - | in progress (parallel lanes) |

Baselines in `ratchets/*.json` marked `local-provisional`, `local-subset` or `local-partial` are replaced from the first nightly artifacts (runbooks in [testing.md](testing.md)); PF-M2-16 (GPU proxy per release) feeds the hero frame baselines afterwards.

Next task by the RESUME rule: finish PF-M3-3, PF-M3-10 and PF-M3-15, then PF-M4-1. The M3 lead report is `reports/master-plans-2026-11/runs/M3-portfolio.md` in the workspace.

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
| portfolio | M4 in progress; last tag `checkpoint/M0` (M1 to M3 not yet tagged) | 2026-12-05 | `c1ab78b` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| portfolio-assistant-api | M1 (`checkpoint/M1`) | 2026-12-05 | `36bfc3b` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| portfolio-backoffice | M1 (`checkpoint/M1`) | 2026-12-05 | `459a5d6` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso | M1 (`checkpoint/M1`); showcase only (OD-81) | 2026-12-05 | `e3b7d87` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso-assistant-api | M1 (`checkpoint/M1`) | 2026-12-05 | `591919c` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso-backoffice | M1 (`checkpoint/M1`) | 2026-12-05 | `5b55c6c` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| vps-ops | M0 (`checkpoint/M0`) | 2026-12-05 | `05a390e` (`origin/develop`) | `docs/master-plan/RESUME.md` |
| pequeverso-marketing | M0 (`checkpoint/M0`) | 2026-12-05 | `6529fd4` (`origin/main`) | `docs/master-plan/RESUME.md` |
| dropshipping-ops | M0 (`checkpoint/M0`) | 2026-12-05 | `f718687` (`origin/main`) | `docs/master-plan/RESUME.md` |

The ecosystem tracker (`engineering-standards/progress/ecosystem.md`, or `vps-ops` until that repo exists) is the source; SHAs are `git -C <repo> rev-parse origin/<branch>` after `git fetch -q` on 2026-12-05 (`main` for the main-only repos `vps-ops`, `pequeverso-marketing`, `dropshipping-ops`, OD-12).

## Milestone log

| Milestone | **M0** Plans merged (`checkpoint/M0`); **M1** Foundation: every task merged or parked, awaiting `checkpoint/M1`; **M2** Quality net: merged to `develop` (PRs #249 to #255), awaiting `checkpoint/M2`; **M3** Performance and interaction: merged except PF-M3-3 and PF-M3-10 (lanes running), PF-M3-7 parked, PF-M3-15 re-score pending; **M4** starting |
|---|---|---|---|---|---|---|---|
| M0 | 2026-11-09 (baseline recorded; closes on merge of the plan PR) | `0a1ff56` | baseline above | Audit measured; plan v2 written; v1 replaced in place | PF-M1-1 | see Current state | see Current state |
