# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Releases are created by
`.github/workflows/release.yml` from `VERSION` and the matching section below; see
[the release automation ADR](docs/decisions/0013-release-automation.md).

## [Unreleased]

### Added

- The release workflow attaches a CycloneDX SBOM (`npm sbom`) to the release and attests it with
  `actions/attest-build-provenance`; `docs/reference/slo.md` records the service level objectives.

### Changed

- Documentation is organized with Diataxis under `docs/` (`tutorials/`, `how-to/`, `reference/`,
  `explanation/`, plus `architecture/` and `decisions/`). Guides, reference pages, diagrams and
  research notes moved with `git mv`; the ADRs moved from `docs/adr/` to `docs/decisions/` with numbers (PF-M4-7).
- The README follows the ecosystem template (80-180 lines); the removed gallery, technology
  badges, architecture detail, command list and source map now live in `docs/`.

### Added

- MADR 4 scaffolding in `docs/decisions/` with a Confirmation section.
- A tutorial (`docs/tutorials/first-change.md`) and a README structure and local-link test
  (`tests/unit/readme.test.ts`).

## [1.0.0] - 2026-10-18

### Changed

- The public-launch label is a single final `v1.0.0`, with application version `1.0.0` in the
  manifest and root lock metadata. On 2026-10-18 the owner requested one final `v1.0.0` tag across
  the repositories and removal of the other tags, superseding the earlier policy of preserving
  occupied tag names and publishing `v1.2.0`. Source commits and historical verification are not
  rewritten.
- Earlier labels `v1.0.0`, `v1.1.0` and `v1.2.0` are recorded as historical source anchors in
  [the release history](https://github.com/gonzalomartinperez/portfolio/blob/develop/docs/release-history.md).
- The `v1.0.0` tag already exists (tagged 2026-10-19 UTC), so the next release must bump `VERSION`.
