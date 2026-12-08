---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Scene route policy: live WebGL only on Home, Stack and Assistant, rendered posters elsewhere

## Context and problem statement

The decorative solar scene used to run on every route: the audit measured one canvas and two `getContext` calls on `/cv` and `/contact` plus roughly 1.4 MB (mobile) of textures on every route (PF-D1). The owner requires the background to stay.

## Decision drivers

- Reading routes must create no WebGL context and download no solar texture.
- The background must keep its identity.
- An unknown path must be safe by default.

## Considered options

- Live scene everywhere (previous state).
- Generic CSS fallback (changes the identity).
- A per-theme rendered poster of the same scene on reading routes, live scene on an allowlist.

## Decision outcome

Chosen option: the poster policy. `src/shared/scene/scene-host.ts` exports `sceneModeFor`, an allowlist of live routes (`/`, `/stack`, `/assistant` and registered `/work` pages, locale prefix stripped); every other path, including the 404, is a poster route by default.

### Consequences

- Good: Reading pages are lighter and use no GPU.
- Good: The allowlist makes a new route poster-only until someone opts it in.
- Bad: Two render paths to keep visually aligned (live scene and poster).
- Bad: A new live route needs a policy edit and a budget review.

### Confirmation

`tests/unit/scene-host.test.ts` pins `sceneModeFor` and locale handling; `tests/browser/no-webgl-on-reading-routes.spec.ts` counts WebGL context requests on reading routes and expects zero; `tests/unit/scene-posters.test.ts` and `tools/scene-budget-plugin.ts` (wired in `next.config.mjs`) guard posters and scene weight.

## More information

Related: [PF-D1 in the master plan](../master-plan/README.md).
