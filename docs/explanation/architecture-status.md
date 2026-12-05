# Architecture status, solar scene, assistant and analytics

Detail moved from the README. The module contract itself lives in [the architecture overview](../architecture/overview.md#source-module-contract).

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../architecture/diagrams/architecture-overview-dark.svg">
  <img src="../architecture/diagrams/architecture-overview-light.svg" alt="Portfolio architecture: reviewed content feeds server-rendered pages and a persistent shell, with separate deployment and optional assistant boundaries." width="640">
</picture>
</p>

[Full-size light](../architecture/diagrams/architecture-overview-light.svg) · [Full-size dark](../architecture/diagrams/architecture-overview-dark.svg) ·
[Editable Mermaid source](../architecture/diagrams/architecture-overview.mmd) · [Diagram guide](../architecture/diagrams/README.md)

## Architecture status and enforcement

Implemented as feature-owned modules with inward dependencies: routes and views
compose the interface; pure policies stay separate from rendering and transport.
The assistant owns its application ports and receives concrete adapters at its entry.
The [module contract](../architecture/overview.md#source-module-contract) is the source of truth.

- **Enforced in CI:** `npm run test:architecture` audits parsed imports, aliases,
  re-exports, dynamic imports and type-only edges. Every source module has a declared
  placement, including importless code. It rejects reversed dependencies, private
  feature imports, cycles, ambient inner-layer clock reads and client paths to server-only code. The
  [negative fixtures](../../tests/unit/architecture.test.ts) must reject representative
  violations while valid composition passes; this runs inside `npm run check`.
- **Deliberate adaptations:** small features do not need empty layers. Named public
  entries and the narrow server-only analytics configuration facade are documented
  in the module contract. Shared capabilities have named owners; exact transitional
  content, contract and media paths have recorded cutover conditions. Static content
  needs no generic repository or DI framework.
- **Pending operational acceptance:** the assistant and analytics remain disabled.
  Effective TLS, CORS, cookies, CSRF, proxy streaming and VPS readiness require their
  owners' verification. Passing source checks does not establish production readiness.

The [decision record and primary bibliography](../explanation/research/clean-architecture.md)
explain how the dependency rule and Microsoft architecture guidance apply here.
Google's engineering practices inform review and quality, not an architecture
certification. The guard's [scope and limits](../explanation/research/clean-architecture.md#scope-of-enforcement)
remain explicit; no universal folder layout or complete security audit is claimed.

The portfolio has no application database or model-provider key. Reviewed content and documents are committed inputs; the optional assistant talks directly to a separately deployed API. [Explore the application, CV publication, and assistant boundaries](../architecture/overview.md).

## Solar scene

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../architecture/diagrams/solar-rendering-dark.svg">
  <img src="../architecture/diagrams/solar-rendering-light.svg" alt="Solar rendering pipeline: a complete static scene remains available while a deferred engine prepares a single render pass, with reading protection and adaptive quality." width="640">
</picture>
</p>

[Full-size light](../architecture/diagrams/solar-rendering-light.svg) · [Full-size dark](../architecture/diagrams/solar-rendering-dark.svg) ·
[Editable Mermaid source](../architecture/diagrams/solar-rendering.mmd) · [Diagram guide](../architecture/diagrams/README.md)

Custom shaders give airless bodies Lommel–Seeliger photometry, gas giants limb darkening,
Earth its oceans, clouds and night lights, and Saturn's rings shadows in both directions.
Bright bodies recede behind reading text so it keeps WCAG contrast, enforced by a browser
test. Reduced motion, missing WebGL, texture failure and context loss keep the complete
static scene; hidden tabs suspend rendering. Each view downloads the smallest map variant
that covers it, full-resolution maps load only when the explorer opens, and content-hashed
maps are cached immutably: about 2.4 MB of textures on desktop and 1.5 MB on phones, down
from 7.2 MB. See the
[specification](../specs/immersive-solar-scene.md) and its
[verification record](../verification/immersive-solar-scene.md).

## Assistant availability

The native assistant is **disabled by default**. Unset or `false`
`ASSISTANT_ENABLED` removes the launcher and returns 404 for `/assistant` and
`/es/assistant`. Activation is not part of this delivery. For isolated development
or fixture verification only, run `ASSISTANT_ENABLED=true npm run dev` or
`ASSISTANT_ENABLED=true npm run build`. Static production output captures this
setting during the build; changing it on an existing build is not a rollout.
CI verifies the enabled conversation suite and a separate disabled Hostinger build.

## Product metrics and privacy

Product analytics has its own **default-off** build gate, `ANALYTICS_ENABLED`.
The optional client sends only reviewed event names, coarse page sections, language,
allowlisted interaction targets and a fresh per-event duplicate-detection ID to the
owned API. The reviewed v2 extension adds closed public regions, 8×8 click cells,
coarse viewport cohorts and geometric section exposure. It excludes forms,
conversations, dynamic canvases and private controls; exposure does not mean reading. It uses no visitor identity, tracking cookie, persistent retry queue or
credentialed assistant transport. Off means the analytics host is absent and no
analytics requests or storage operations occur.

The footer provides a native EN/ES privacy disclosure with actual feature states,
local theme storage, external links and public contact. It is not a consent banner
or a claim of legal compliance. Optional measurements needing consent stay off.
Activation, retention approval and effective hosting/proxy log policies remain
separate readiness decisions. See the [analytics contract and limits](../specs/product-analytics.md).
CI's enabled analytics build uses only a loopback synthetic sink; it does not
activate collection on the public site or call a model provider. The
[aggregate interaction specification](../specs/aggregate-interaction-analytics.md)
records the pinned public contract, client bounds and separate real API/backoffice
acceptance requirements.

