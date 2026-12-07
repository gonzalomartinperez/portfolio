# Architecture decision records

Decisions use [MADR 4](https://adr.github.io/madr/); copy [template.md](template.md) and number new
records `NNNN-title.md`. Every record has a Confirmation section naming the check that keeps it true.
The planned list is in [the target state](../master-plan/target-state.md); the rewrite of existing
records into this directory is scheduled for milestone M4, so these ADRs keep their current paths.

| Record | Decision |
| --- | --- |
| [Site architecture parity](../adr/site-architecture-parity.md) | Paired-site source layout and ownership roots |
| [Test runner: Vitest](../adr/test-runner-vitest.md) | Unit test runner choice |
| [Release automation](../adr/release-automation.md) | VERSION and CHANGELOG driven releases |
| [Dependabot weekly group](../adr/dependabot-weekly-group.md) | Single weekly dependency PR |
| [Strict script-src by hash](0011-strict-script-src-by-hash.md) | Per-page hashes generated after the build, Report-Only first |
| [Split environment modules](0012-split-environment-modules.md) | `config/env.server.ts` and `config/env.public.ts` are the only `process.env` readers |
