<!-- Variant: PUBLIC -->
<div align="center">
  <img src='docs/assets/portfolio-mark.svg' alt="" width="56" height="56">
  <h1>Gonzalo Martin Perez: AI engineer portfolio</h1>
  <p>Applied AI, RAG and evals in two languages and two themes, with a realistic 3D solar scene.</p>
  <a href='https://github.com/gonzalomartinperez/portfolio/actions/workflows/ci.yml'><img alt="CI" src='https://github.com/gonzalomartinperez/portfolio/actions/workflows/ci.yml/badge.svg?branch=develop'></a>
  <a href='LICENSE'><img alt="License" src='https://img.shields.io/github/license/gonzalomartinperez/portfolio'></a>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/gallery/home-hero-dark.webp">
  <img src="docs/gallery/home-hero-light.webp" alt="Portfolio home: name, positioning, calls to action and the technology sphere over a realistic solar system" width="100%">
</picture>

## Why

Recruiters and engineering leads need proof, not adjectives. This site presents production
experience, reviewed CVs and interactive architecture diagrams in English and Spanish, with dark
and light themes. It aims to be fast, accessible and readable. Content claims are reviewed
before they ship; the measured gaps against that aim are recorded in the
[master plan progress log](docs/master-plan/progress.md) and the [scorecard](docs/master-plan/scorecard.md).

## Highlights

- Eight routes in two languages, with the same path segments in both ([site contents](docs/reference/site-contents.md)).
- Interactive, keyboard-accessible architecture diagrams for three roles (Rampy, Teamcubation, Cooperativa Obrera); the other roles have none.
- A lazy Three.js hero and a single-pass solar scene with complete static fallbacks ([architecture status](docs/explanation/architecture-status.md)).
- An AST guard enforces module ownership, cycles and client/server separation ([module contract](docs/architecture/overview.md#source-module-contract)).
- Required CI checks and ratchet files record quality, with the gaps stated openly: the scorecard tool exists but has not produced a CI artifact yet, and the Lighthouse and fluidity baselines wait for the first release ([CI workflow](.github/workflows/ci.yml), [ratchets](ratchets/), [scorecard](docs/master-plan/scorecard.md)).

## Architecture

```mermaid
C4Context
  title Portfolio: system context
  Person(visitor, "Visitor", "Recruiter or engineering lead")
  System(site, "Portfolio site", "Next.js App Router, EN/ES")
  System_Ext(host, "Hostinger", "Managed Node.js hosting")
  System_Ext(assistant, "Assistant API", "Optional, disabled by default")
  Rel(visitor, site, "Reads")
  Rel(host, site, "Serves")
  Rel(site, assistant, "Calls when enabled")
```

Routes and views compose the interface; features own their models, adapters and presentation, and
dependencies point inward. The site has no application database and holds no model-provider key.
Details: [architecture overview](docs/architecture/overview.md).

## Quickstart

```bash
npm run setup   # verify Node, install locked dependencies, run the check
npm run check   # mirrors CI: repository checks, lint, build, budgets
npm run dev     # http://localhost:3000
```

Requirements: the Node.js LTS version in [.nvmrc](.nvmrc); no Docker or credentials. A devcontainer
is available. See [run locally](docs/how-to/run-locally.md) for every command.

## Usage

The live site is [gonzalomartinperez.com](https://gonzalomartinperez.com). Locally the default
build runs without credentials; the assistant and analytics are off unless enabled at build time.
Start with the [first-change tutorial](docs/tutorials/first-change.md) or the
[development guide](docs/how-to/develop.md). Screenshots are in the [gallery](docs/gallery/README.md).

## Quality

| Gate | Tool | Threshold |
| --- | --- | --- |
| Required check | `ci-gate` over the [CI workflow](.github/workflows/ci.yml) | green on every pull request |
| Lint and types | Biome, TypeScript strict | zero errors in `npm run check` |
| Module boundaries | `npm run test:architecture` | negative fixtures reject violations |
| Accessibility | axe in Playwright | [a11y ratchet](ratchets/a11y.json) |
| Performance | Bundle ceilings in CI; Lighthouse is a provisional local baseline, not yet a CI gate | [bundle ratchet](ratchets/bundle.json), [Lighthouse ratchet](ratchets/lighthouse.json) |
| Tests | Vitest with a whole-scope coverage floor, mutation testing on changed files | [coverage ratchet](ratchets/coverage.json) (61/64/62/61, plan target 75 for branches); the full mutation baseline is still a local subset |

Current scores: [scorecard](docs/master-plan/scorecard.md). Latest runs:
[CI](https://github.com/gonzalomartinperez/portfolio/actions/workflows/ci.yml).

## Documentation

[Documentation index](docs/README.md), organized with Diataxis:

- Tutorials: [make your first change](docs/tutorials/first-change.md).
- How-to: [develop](docs/how-to/develop.md), [run locally](docs/how-to/run-locally.md), [deploy to Hostinger](docs/how-to/deploy-hostinger.md), [weekly dependency PR](docs/how-to/handle-the-weekly-dependency-pr.md).
- Reference: [editorial guidelines](docs/reference/editorial-guidelines.md), [public content](docs/reference/public-content.md), [technology catalogue](docs/reference/technology-catalogue.md), [code quality](docs/reference/code-quality.md), [engineering standards](docs/reference/engineering-standards.md).
- Explanation: [architecture](docs/architecture/overview.md), [design system](docs/explanation/design-system.md), [native assistant](docs/explanation/native-assistant.md), [research](docs/explanation/research/portfolio-2026-09-12.md).
- Decisions: [ADRs](docs/decisions/README.md). Plan: [master plan](docs/master-plan/README.md). History: [changelog](CHANGELOG.md).

## Ecosystem

| Repository | Role |
|---|---|
| [portfolio](https://github.com/gonzalomartinperez/portfolio) | Public bilingual portfolio site |
| [portfolio-assistant-api](https://github.com/gonzalomartinperez/portfolio-assistant-api) | Portfolio assistant API (RAG, evals) |
| [portfolio-backoffice](https://github.com/gonzalomartinperez/portfolio-backoffice) | Portfolio backoffice (IAM, operations) |
| [pequeverso](https://github.com/gonzalomartinperez/pequeverso) | Pequeverso public store site |
| [pequeverso-assistant-api](https://github.com/gonzalomartinperez/pequeverso-assistant-api) | Pequeverso shopping assistant API |
| [pequeverso-backoffice](https://github.com/gonzalomartinperez/pequeverso-backoffice) | Pequeverso backoffice (IAM, operations) |
| vps-ops (private) | Operations CLI and deploy contract |

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [SUPPORT.md](SUPPORT.md) and
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Scope and limits

- A public showcase maintained by one person; priorities and releases stay with the maintainer.
- The assistant and product analytics are disabled in the public delivery; implemented clients are not evidence of an activated service.
- No CMS, application database or third-party tracking SDK.
- Personal content and media are not relicensed by the code license ([NOTICE.md](NOTICE.md)).

## License

Code is under the [MIT License](LICENSE); see the [content scope and third-party notices](NOTICE.md).
