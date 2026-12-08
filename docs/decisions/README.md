# Architecture decision records

Decisions use [MADR 4](https://adr.github.io/madr/); copy [template.md](template.md) and number new
records `NNNN-title.md`. Every record has a Confirmation section naming the check that keeps it true.
The planned list is in [the target state](../master-plan/target-state.md#8-adrs-to-write-madr-4-docsdecisions).
Numbers follow that list where the decision matches; 0013 and 0014 hold the two records moved from
`docs/adr/`, and 0015 upward are decisions taken after the list was written.

| No. | Record | Decision |
| --- | --- | --- |
| 0001 | [Site architecture parity](0001-site-architecture-parity.md) | Paired-site source layout and ownership roots |
| 0002 | [Feature-first layers and AST guard](0002-feature-first-layers-and-guard.md) | Layers and public entries enforced by `tools/architecture.ts` |
| 0004 | [Styling split](0004-styling-tailwind-and-css-modules.md) | Tailwind and owned primitives for controls, CSS Modules for page geometry and motion |
| 0005 | [Scene route policy](0005-scene-host-and-route-policy.md) | Live WebGL on Home, Stack and Assistant; posters elsewhere |
| 0009 | [Hosting contract](0009-hosting-contract-next-start-node-24.md) | Next.js server on Hostinger, Node 24, no static export |
| 0010 | [Test runner: Vitest](0010-test-runner-vitest.md) | Unit test runner choice and Stryker with the Vitest runner |
| 0011 | [Strict script-src by hash](0011-strict-script-src-by-hash.md) | Per-page hashes generated after the build, Report-Only first |
| 0012 | [Split environment modules](0012-split-environment-modules.md) | `config/env.server.ts` and `config/env.public.ts` are the only `process.env` readers |
| 0013 | [Release automation](0013-release-automation.md) | VERSION and CHANGELOG driven releases |
| 0014 | [Dependabot weekly group](0014-dependabot-weekly-group.md) | Single weekly dependency PR |
| 0015 | [Bundle ratchet](0015-bundle-ratchet.md) | Per-route JavaScript sizes that only go down |
| 0016 | [Coverage and mutation gates](0016-coverage-and-mutation-gates.md) | Floors, 85 percent diff coverage, scoped mutation |
| 0017 | [Ratchet warn age](0017-ratchet-warn-age-policy.md) | Warn mode expires after 14 days by default |
| 0018 | [Playwright lane split](0018-playwright-lane-split.md) | Journey lane for docs PRs, full matrix otherwise |
| 0019 | [Assistant build-time flag](0019-assistant-build-time-flag.md) | Default-off assistant captured at build time |

## Unassigned numbers

0003 (Instrument blue tokens), 0006 (hero particle system), 0008 (motion system and View Transitions)
and 0007 (GSAP removal) are reserved by the target state for decisions whose work is not merged or
has no confirming check yet.
0020 is the next free number.
