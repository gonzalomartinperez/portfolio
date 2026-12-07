---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Browser tests: a journey lane for documentation PRs and the full matrix otherwise

## Context and problem statement

The full Playwright matrix (desktop, Pixel 7, assistant on Firefox, iPhone WebKit, visual) in eight shards is costly for a documentation-only change, but dropping browsers would hide regressions in code PRs (OD-72: CI is dynamic per PR type).

## Decision drivers

- Documentation PRs must stay cheap and fast.
- Code PRs keep full cross-browser coverage.
- Real-device behaviour needs WebKit on every pull request (PF-D9).

## Considered options

- Always run the full matrix.
- Skip browsers for docs PRs.
- A `BROWSER_LANE` switch: tests tagged `@journey` on Chromium and iPhone WebKit in four shards for docs-profile PRs into `develop`; everything else runs the full matrix in eight shards.

## Decision outcome

Chosen option: the lane split in `playwright.config.ts` (`BROWSER_LANE=pr` selects journey projects) wired from `.github/workflows/ci.yml`, where the lane is `pr` only when the PR targets `develop` and the classified profile is `docs`. Lane-private specs (`gpu-proxy`, `fluidity`) are excluded from shared projects and have their own configs.

### Consequences

- Good: Docs PRs run four shards instead of eight.
- Good: iPhone WebKit runs in both lanes.
- Bad: Two lanes can diverge; journey tagging must be maintained.
- Bad: Playwright WebKit on Linux is not Safari.app.

### Confirmation

`tests/unit/browser-lane.test.ts` pins the lane selection; `tests/unit/browser-ci-planner.test.ts` and `tools/browser-ci-planner.ts` balance shards; `tests/unit/ci-profile.test.ts` pins the profile classification used by `ci.yml`.

## More information

Related: [ADR 0009](0009-hosting-contract-next-start-node-24.md).
