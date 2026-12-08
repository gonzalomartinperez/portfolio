---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Hosting contract: normal Next.js server on Hostinger, Node 24, no static export

## Context and problem statement

Production runs on Hostinger managed Node.js hosting (not Cloudflare Pages or Workers), built from `main`. Static export versus `next start`, and the runtime version, decide what the host and CI must prove (PF-D19).

## Decision drivers

- Do not break the working hosting and DNS settings.
- Headers, redirects and the assistant gate need the Next.js server.
- The host has an old glibc, where the native SWC binding cannot load.

## Considered options

- Static export (`output: export`) to any static host.
- A custom server.
- The standard Next.js server (`npm run build` then `npm run start`) on Node 24.

## Decision outcome

Chosen option: the standard Next.js server on Node 24 (`engines` `>=24.6.0 <25`, `.nvmrc` 24.22.0). The build relies on the automatic SWC WebAssembly fallback on glibc 2.28, and `next.config.mjs` is the one JSDoc-typed JavaScript exception. Node 26 is a non-blocking forward signal only. Settings are recorded in [the Hostinger how-to](../how-to/deploy-hostinger.md).

### Consequences

- Good: Response headers, redirects and the disabled-assistant 404 work as configured.
- Good: Hosting regressions are caught before `main`.
- Bad: Per-page CSP hashes (ADR 0011) must be generated after the build because there is no per-request rendering.
- Bad: WASM SWC makes host builds slower than native.

### Confirmation

The `hosting` job in `.github/workflows/ci.yml` builds on the Rocky Linux 8 container (digest pinned), asserts `glibc 2.28` and that SWC loaded as WASM; `.github/workflows/compat-node26.yml` is the non-blocking Node 26 signal; `tests/unit/devcontainer.test.ts` keeps documented commands equal to CI; `tools/smoke-test.ts` runs `npm run test:smoke` against a built server.

## More information

Related: [ADR 0011](0011-strict-script-src-by-hash.md), [ADR 0013](0013-release-automation.md).
