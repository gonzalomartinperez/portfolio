# Documentation

Documentation follows the [Diataxis](https://diataxis.fr/) split.

| Kind | Pages |
| --- | --- |
| Tutorials | [Make your first change](tutorials/first-change.md) |
| How-to | [Develop](how-to/develop.md) · [Run locally](how-to/run-locally.md) · [Deploy to Hostinger](how-to/deploy-hostinger.md) · [Handle the weekly dependency PR](how-to/handle-the-weekly-dependency-pr.md) |
| Reference | [Technology catalogue](reference/technology-catalogue.md) · [Public content](reference/public-content.md) · [Editorial guidelines](reference/editorial-guidelines.md) · [Code quality](reference/code-quality.md) · [Engineering standards](reference/engineering-standards.md) · [Service level objectives](reference/slo.md) · [Skill discovery](reference/skill-discovery.md) · [Site contents](reference/site-contents.md) · [Built with](reference/built-with.md) · [Licensing](reference/licensing.md) · [Asset provenance](reference/assets/solar-system.md) |
| Explanation | [Architecture](architecture/overview.md) · [Architecture status](explanation/architecture-status.md) · [Delivery and quality](explanation/delivery-and-quality.md) · [Design system](explanation/design-system.md) · [Native assistant](explanation/native-assistant.md) · [Research notes](explanation/research/portfolio-2026-09-12.md) |
| Decisions | [Architecture decision records](decisions/README.md) |
| Records | [Specifications](specs/) · [Verification](verification/) · [Gallery](gallery/README.md) · [Release history](release-history.md) · [Security handling](security-handling.md) · [Master plan](master-plan/README.md) |

## Source and documentation map

| Location | Contents |
| --- | --- |
| [src/app](../src/app/) | Routes, layouts, metadata, and global styles |
| [src/views](../src/views/) | Server page composition |
| [src/shell](../src/shell/) | Persistent layout, navigation, locale and theme controls |
| [src/features](../src/features/) | Feature-owned models, adapters and interactive presentation |
| [src/shared](../src/shared/) | Reusable presentation, identity marks and owned UI primitives |
| [content](../content/) | Typed per-locale content and the shared interface-copy contract |
| [tests](../tests/) / [tools](../tools/) | Unit, browser, integration and rollout cases; build and verification tools |
| [.github](../.github/) | Trusted workflows and repository maintenance configuration |
| [.agents/skills](../.agents/skills/) | Canonical procedures; Claude adapters link to these |
| [Architecture](architecture/overview.md) | Application boundaries, reviewed CV publication, and the disabled assistant integration |
| [Design system](explanation/design-system.md) | Direction, tokens for both themes, typography, motion, the hero field |
| [Solar scene spec](specs/immersive-solar-scene.md) | Acceptance criteria, rendering decisions and measured verification |
| [Solar assets](reference/assets/solar-system.md) | Texture provenance, licenses and runtime sizes |
| [Initial release spec](specs/portfolio-initial-release.md) | Scope, acceptance criteria, and decisions |
| [Research note](explanation/research/portfolio-2026-09-12.md) | Sources behind those decisions, including the weak ones |
| [Contributing](../CONTRIBUTING.md) | Reproducible setup, focused checks, review and coordination |
| [Security policy](../SECURITY.md) | Private vulnerability reporting through GitHub; [repository handling](security-handling.md) covers safe evidence and exposure |
| [Development guide](how-to/develop.md) | Code conventions, SDD, branches, agents, and review |
| [Code-quality standard](reference/code-quality.md) | Readable code, necessary comments, useful API documentation |
| [Editorial guidelines](reference/editorial-guidelines.md) | Natural bilingual copy, evidence-aware claims, technology and brand presentation |
| [Public-content contract](reference/public-content.md) | Approved data projection, generated CV and reviewed document releases |
| [Dependency updates](how-to/handle-the-weekly-dependency-pr.md) | Manual Dependabot review, trusted metadata assessment and operator inspection |
| [Technology guide](reference/technology-catalogue.md) | Version policy, compatibility, and maintenance |
| [LinkedIn branding](reference/linkedin-branding.md) | Reviewed Featured thumbnail, provenance and manual-upload assets |
| [CI efficiency](explanation/research/ci-efficiency.md) | Measured timing, complete balanced coverage and package-cache strategy |
| [Deployment guide](how-to/deploy-hostinger.md) | Hostinger setup and the CI/CD boundary |
| [Native assistant guide](explanation/native-assistant.md) | Lazy panel, imported API contract, session ownership and activation checks |
| [AGENTS.md](../AGENTS.md) / [CLAUDE.md](../CLAUDE.md) | Shared agent contract and Claude entrypoint |



Place route conventions in `src/app`, server composition in views/shell and
cohesive behavior in its owned feature. Tests and build tooling stay separate from
application code; documentation records decisions and bounded evidence. Names
follow existing TypeScript/React conventions and Next.js reserved filenames; small
features do not need empty layers. See the [enforced module map](architecture/overview.md#source-module-contract).

Code, documentation, and commit messages are English; the published interface ships in
English and Spanish. Task branches follow `type/kebab-case-description` naming and are
deleted after integration; `main` and `develop` remain protected. See the development
guide and [contribution guide](../CONTRIBUTING.md) before contributing.
