# Engineering standards and session ownership

Reviewed 2026-10-18. This repository owns the public portfolio. Shared engineering
principles do not authorize one session to change another repository or deploy it.

## Concurrent responsibility agreement

| Session | Exclusive scope | Coordination boundary |
| --- | --- | --- |
| Portfolio | Public website | Site architecture, client integration, quality rules and public documentation. No API or infrastructure edits. Private career authoring requires separate scope. |
| Portfolio services | Separately maintained API and project backoffice | Project aggregates, authorization and assistant operations. Public client changes require a committed contract handoff; no browser access to private tokens, databases or infrastructure controls. |
| Pequeverso | Separately maintained storefront, API and project backoffice | Independent product data, credentials, collection and consent decisions. No portfolio, career or infrastructure writes and no implicit assistant activation. |
| VPS operations | Private operations tooling | Inventory, runtime baseline, Coolify/reverse proxies, recovery and deployment acceptance. No application writes or implicit deployment. |

The owners confirmed these boundaries through direct coordination. Private operator
records are maintained by their owner and are not prerequisites for reading,
building or verifying this public repository. Architecture, contracts and acceptance
evidence are documented here. Other repositories' reported checks remain attributed
handoffs, not this repository's verification.

Project backoffices can present website metrics and assistant operations as distinct
bounded areas. This public site supplies only its closed, default-off event contract;
it neither implements those private dashboards nor exposes their read credentials.
Renaming a repository does not change a wire schema, persistent service name,
production setting or activation decision.

Each writer uses a separate registered worktree and a task branch. One coordinator
owns manifests, lockfiles, source integration and protected PR promotion for this
repository. Communicate contract, port and ownership changes before touching shared
surfaces. Never exchange secrets in session messages or documentation.

## Architecture contract

Use the [module map](../architecture/overview.md#source-module-contract) and run
`npm run test:architecture` during development. It is the first part of
`npm run check`, which is mandatory in the existing protected quality gate.

- Routes, views and shell compose features; lower layers cannot import composition.
- Reviewed content does not import components, features or framework presentation.
- Named shared capabilities do not import features or page composition. Shared UI,
  styles and motion do not depend on product content. Editorial and identity
  renderers retain only their reviewed neutral content dependencies.
- Feature internals are private outside the feature; add a deliberate named entry
  and its rationale when a new integration is needed.
- Domain dependencies point inward, without direct environment I/O. Renderers and
  transport adapters cannot import presentation. Assistant application code owns its ports;
  API-generated contracts belong to concrete adapters.
- Runtime and type-only cycles are errors. Client runtime paths cannot reach
  `server-only` modules or Node builtins.
- Keep lazy boundaries explicit; do not add cross-feature export barrels.

The guard is a source dependency policy, not a security certification. See the
[research record](../explanation/research/clean-architecture.md#scope-of-enforcement) for limits.

## Toolchain and upgrades

The executable authorities are `.nvmrc`, `package.json`, both committed lockfiles,
`playwright.config.ts`, and the pinned browser image in `.github/workflows/ci.yml`.
Restore with `nvm use` and `npm ci`; never share `node_modules` across worktrees.
Runtime and development compatibility are distinct: current application hosting
also verifies Node 24.6 on GLIBC 2.28, while development uses Node 24.22.

At this review the portfolio locks Next/SWC 16.4.2, React 19.3.1, TypeScript 7.0.2,
Biome 2.5.15 and Playwright 1.64.1. The browser package and official Noble image
are updated together, with the registry manifest digest pinned in CI. These are
verified repository selections, not universal cross-repository pins or permanent
claims of latest versions. See the [toolchain review](../explanation/research/toolchain-2026-10-17.md).
Babel Parser
7.29.9 is dev-only and compatible with both retained Node baselines. The CI provenance
helper deliberately verifies the reviewed development runtime; update its baseline
and fixtures together with `.nvmrc` after a toolchain compatibility review.

Direct dependencies use exact versions and lockfiles; CI tests that contract.
Keep Next/SWC aligned. Pin third-party Actions and container images by digest.
No canaries, experimental compiler APIs, global tool upgrades, or dependency patches
just to silence warnings. Inspect supported releases and advisories for upgrades.
Do not infer that identical stacks are necessary across Python APIs, ops and web.

## Code and review

The [code-quality standard](code-quality.md) adapts Google's engineering practices
and Microsoft's engineering playbook to this repository. Prefer explicit inputs,
cohesive functions, strict types, early validation, useful comments and behavior
checks. Preserve Next.js conventions and Biome-owned formatting. Do not introduce
unnecessary classes, adapters or abstractions around static data.

Review outcomes, failure paths, concurrency, accessibility, performance, data
exposure and maintenance cost. Distinguish defects from preferences. A private
contract or unsupported claim is not acceptable public content. Never weaken
checks, hide warnings, or bypass branch protections to finish a task.

## Required verification and release

Core separates workflow validation, full-history secret checks, source quality,
verified enabled build, observed hosting, browser coverage and performance checks.
Its full aggregate rejects skipped or cancelled constituents. Eight duration-balanced
browser groups reuse one integrity-bound build; the separate GLIBC 2.28 build and
smoke keep both features disabled. Nightly freezes one permitted source and reuses
one build across disjoint browser/visual groups, internal links and bundle checks.
See the [CI migration contract](../specs/paired-ci-profiles.md) for protected-context
migration and acceptance evidence.

Keep timeouts, retries, fail-on-flaky behavior and exact test selection intact.
Negative architecture fixtures must fail on representative invalid code, while
legitimate type imports, resources and lazy composition remain accepted. This adds
no redundant build or matrix job. Required CI does not prove deployment: verify
actual served routes separately when an authorized release is deployed.

Task PRs target `develop`; only `develop` releases to `main`. Assistant activation,
VPS deployment, account changes and secret management remain separate decisions.

Dependency proposals follow the [manual review policy](../how-to/handle-the-weekly-dependency-pr.md).
The trusted metadata assessment has read-only permissions and cannot merge or
approve proposals; dependency-policy fixtures run inside the ordinary source gate.
