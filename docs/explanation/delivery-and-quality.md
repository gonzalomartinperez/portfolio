# Delivery and quality

Ownership, delivery flow and quality practices.

Developed and maintained exclusively by Gonzalo Martin Perez, this public portfolio
is live on managed Hostinger Node.js hosting. Suggestions, bug reports and constructive
feedback are welcome through the existing [contact channels](https://gonzalomartinperez.com/contact);
priorities, implementation, review and releases remain the maintainer's responsibility.

This repository
owns its website, reviewed public content and optional assistant client. The assistant
API, private backoffice and VPS operations have separate owners and release gates;
this application does not provision or operate them.

The assistant remains **disabled** in the public delivery. Its implemented client
and fixture-tested flows are not evidence of an activated production service.
Specifications record intended behavior; [verification records](../verification/)
record tested conditions. Required CI checks and an observed deployment are separate
pieces of evidence, as described in [deployment](../how-to/deploy-hostinger.md).

[Release history](../release-history.md) records the owner-requested `v1.0.0`
launch label and preserves the original source anchors and verification history.

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../architecture/diagrams/delivery-flow-dark.svg">
  <img src="../architecture/diagrams/delivery-flow-light.svg" alt="Protected delivery: task pull requests enter develop, release pull requests promote to main, and Hostinger deploys. Each pull request requires quality, browser and hosting compatibility checks." width="640">
</picture>
</p>

[Full-size light](../architecture/diagrams/delivery-flow-light.svg) · [Full-size dark](../architecture/diagrams/delivery-flow-dark.svg) · [Editable Mermaid source](../architecture/diagrams/delivery-flow.mmd)

- **Deliberate scope:** no CMS, application database or third-party tracking SDK: static routes,
  typed content, and client boundaries only where interaction actually requires them.
- **Decisions written down:** the [design system](../explanation/design-system.md), specifications in
  [docs/specs](../specs/) and the [research note](../explanation/research/portfolio-2026-09-12.md)
  record what was chosen, what was rejected, and where the evidence is weak.
- **Traceable changes:** task branches integrate into `develop`; only `develop` can promote to `main`.
- **Verifiable quality:** [CI runs](https://github.com/gonzalomartinperez/portfolio/actions/workflows/ci.yml)
  expose lint, type-check, build, budget and browser results; flaky tests fail the gate.
- **Measured performance:** transfer budgets for scene JavaScript, styles, HTML and images,
  plus recorded frame-pacing and GPU-memory measurements with their conditions.
- **Structured AI collaboration:** six focused skills share one source of instructions,
  with clear ownership, review, and integration boundaries.

These are repository practices, not claims about completed client projects or application AI
features. Playwright and axe check production routes, both themes, keyboard journeys and failure
fallbacks. Automated tests complement visual review; they do not certify accessibility, security
or deployment success. Verification records in [docs/verification](../verification/) keep the
conditions and remaining limits of each release; the
[current release ledger](../specs/release-2026-10-03.md) reconciles combined requests.

