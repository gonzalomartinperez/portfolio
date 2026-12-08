# Rubric v2 calibration, first evaluator run (PF-M2-15)

Date: 2026-11-14. Rubric: [rubrics.md](rubrics.md) v2, criteria unchanged. This file records the clarified reading notes that were needed for independent evaluators to agree, and the results. Per the plan, a score is accepted only when two fresh evaluators agree within 3 points. When they did not, the lens was rerun with a clarified note.

## Method

- Evaluators were fresh agents. Each saw the repository, the evidence and the rubric, never the planner's provisional scores. They were told not to open `scorecard.md`, `progress.md`, `README.md` (master plan) or `ratchets/scorecard.json`.
- Evidence:
  - A screenshot pack of the production build of `develop` `f193968`: 13 routes, dark and light, 390 and 1440 px, reduced motion.
  - `audit.md` measurements.
  - The M1 lead report (repository settings).
  - For the developer lens, the repository at the local M2 stack tip `m2-stack/15-widget-scaffolding` (`85c0486`).
- None of the M2 stack had run in GitHub CI at evaluation time, so CI-dependent criteria count as unmet for lack of run evidence.
- The recorded score is the lower of the final pair.

## Results

| Axis | Round 1 (runs 1, 2) | Round 2 (runs 3, 4; clarified notes) | Round 3 (runs 5, 6) | Final pair delta | Recorded score |
|---|---|---|---|---|---|
| D1 Architecture | 86, 84 | 89, 90 | - | 1 | 89 |
| D2 Code quality | 72, 72 | 72, 68 | 70, 70 | 0 | 70 |
| D3 Tests | 68, 66 | 72, 70 | - | 2 | 70 |
| D4 CI/CD | 78, 76 | 82, 82 | - | 0 | 82 |
| D5 Security | 74, 78 | 90, 92 | - | 2 | 90 |
| D6 Performance | 72, 68 | 74, 76 | - | 2 | 74 |
| D7 Observability | 55, 60 | 72, 72 | - | 0 | 72 |
| D8 Docs and DX | 86, 80 | 90, 76 | 84, 92 | 8 (not converged) | 84 |
| P1 Visual design | 78, 72 | 73, 73 | - | 0 | 73 |
| P2 Interaction | 80, 70 | 77, 82 | 82, 82 | 0 | 82 |
| P3 Accessibility | 82, 84 | 82, 83 | - | 1 | 82 |
| P4 Responsive | 76, 72 | 76, 76 | - | 0 | 76 |
| P5 Theme parity | 88, 70 | 95, 90 | 85, 90 | 5 (not converged) | 85 |
| P6 Consistency | 90, 86 | 90, 86 | 88, 90 | 2 | 88 |
| R1 First screen | 88, 86 | - | - | 2 | 86 |
| R2 Proof | 86, 84 | - | - | 2 | 84 |
| R3 Writing | 88, 88 | - | - | 0 | 88 |
| R4 Credibility | 86, 85 | - | - | 1 | 85 |
| R5 Calls to action | 87, 90 | - | - | 3 | 87 |
| R6 Polish | 84, 86 | - | - | 2 | 84 |
| R7 Differentiation | 90, 90 | - | - | 0 | 90 |

**Not converged after three rounds:**

- **D8** (84 vs 92). One evaluator counted the skill activation-eval criterion as met. The other found that `tools/check-skills.py` validates eval structure only, and that nothing runs activation against a model. The round-3 note says structure-only validation is unmet, so 84 is the correct reading of the note. It is recorded but not accepted.
- **P5** (85 vs 90). The evaluators counted three and two light-only defects respectively. The washed-out planets in light appear in both counts.

Both axes need one more calibrated pair at the M3 re-score (PF-M3-15). That run should start with these notes and a shared defect list for P5.

## Clarified notes (rubric v2 readings, not criteria changes)

### Lens 1, developer

- **Repository settings count as evidence.** CodeQL default setup, private vulnerability reporting and the rulesets are recorded in the M1 lead report. zizmor runs inside the engineering-standards reusable `security` workflow.
- **Image SBOM and provenance do not apply.** No container image is shipped; Hostinger builds the site.
- **Observability on a static site.** Logs and request ids do not apply. The applicable criteria are `build-info.json`, post-deploy verification, synthetic smoke and SLOs. Undefined SLOs mean a critical criterion is unmet.
- **D8 evidence:**
  - A reviewed README resync PR is evidence of template conformity.
  - "ADR 0010" is `docs/decisions/0010-test-runner-vitest.md`.
  - Structure-only skill validation without activation runs is unmet.
- **Band placement when a critical criterion is unmet:** 80–84 for one, 74–79 for two, 66–73 for three or more. D2 is placed by the exact count: 0 → 90, 1 → 82, 2 → 77, 3 → 70.

### Lens 2, designer

- **P1.** The DTCG-and-lint criterion is unmet without both. Placement is by colour-literal count outside the token files:
  - 0–5 → 82–84
  - 6–20 → 76–81
  - more than 20 → 70–75
- **P2.** There are three criteria:
  - **Durations:** 150–300 ms on user-triggered UI transitions.
  - **Properties:** transform and opacity only, for movement and reveal animation. Hover colour, border or shadow feedback under 200 ms is state feedback, not motion.
  - **Reduced motion and async states:** reduced motion tested, plus loading, empty and error states in the async components.

  Placement: 90 when all are met, then 82, 77 and 72 for one, two and three unmet.
- **P4.** The critical criteria are no overflow from 320 to 1920 px, Chromium, Firefox and WebKit-iPhone journeys green, and a committed visual baseline. Placement is by the number unmet.
- **P5.** Score = 100 − 5 × (number of distinct light-only defects, each cited in both themes), with a floor of 60.
- **P6.** If the critical criterion is met, start at 92 and subtract 2 per cited cross-route inconsistency.

### Lens 3, recruiter

No clarification was needed: every axis converged in the first round.

## Freeze

With these notes, rubric v2 is frozen for this repository. A criterion change bumps the rubric version and rescores the baseline (rubrics.md). Add a note here only when an evaluator pair disagrees about how to read an existing criterion.
