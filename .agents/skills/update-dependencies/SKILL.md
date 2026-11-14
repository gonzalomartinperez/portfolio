---
name: update-dependencies
description: Use when evaluating or applying requested dependency upgrades with supported stable versions and verified compatibility. Not for updating all packages during ordinary feature work.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Update Dependencies

1. Read AGENTS.md, package.json, the lockfile, and .nvmrc. Distinguish evaluation from authorized upgrades.
   For Dependabot proposals, follow [the manual dependency policy](../../../docs/how-to/handle-the-weekly-dependency-pr.md):
   metadata assessment and `dependencies` never authorize a merge. Preserve
   pending proposals and use the current head’s required CI and actual human review.
2. Read [the compatibility procedure](references/compatibility.md) for runtime,
   compiler or browser upgrades; it identifies this repository's coupled files and
   evidence requirements without freezing version numbers in the skill.
   Check official support policies, release notes, security advisories, engines, and peer dependency ranges for the proposed versions.
3. Prefer Node and Next supported LTS lines. Read README.md for the validated TypeScript baseline and integration caveats; recommend major migrations separately with evidence. Check compiler-API consumers and native optional packages when evaluating TypeScript changes.
   Consult docs/reference/technology-catalogue.md and docs/how-to/deploy-hostinger.md for the tested host contract.
   Keep Next.js and SWC WASM versions aligned; preserve existing lockfile platform
   selectors. Compiler/runtime changes must pass both quality and Hostinger/GLIBC
   CI jobs. Distinguish installed package availability from the loader actually
   using it; check fallback/download logs when upgrading Next.js.
   Tailwind's native build dependencies must also pass the hosting lane. Review
   upstream changes before refreshing owned shadcn source; do not overwrite local
   theme, semantics or accessibility adaptations with registry defaults.
4. Other libraries may have no LTS policy. Select compatible stable releases, not prereleases or a latest tag blindly.
5. For authorized changes, pin direct versions, update the lockfile with npm, and keep changes scoped. Never use force, legacy-peer-deps, or ignored errors to hide incompatibility.
6. Verify npm ci, npm ls --all, npm audit, npm run check, and relevant production behavior. Explain advisories that remain; do not apply forced audit fixes.
7. Document why a major is adopted or deferred, checks performed, and maintenance implications. Do not modify the machine-wide Node default or merge automated update PRs without authority.
