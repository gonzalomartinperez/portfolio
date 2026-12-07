---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# The assistant is a build-time flag, default off, with privacy limits on what it stores

## Context and problem statement

The native assistant must ship dormant: no launcher, and `/assistant` returns 404 until the owner activates it. The flag also gates what the client may do with visitor data.

## Decision drivers

- Activation is an owner decision, never an accident.
- A disabled build must be provably clean.
- Provider and session credentials must never reach URLs or `localStorage`.

## Considered options

- A runtime flag read per request.
- Feature branches.
- A build-time `ASSISTANT_ENABLED` captured into the static output, default off, with a separate disabled build in CI.

## Decision outcome

Chosen option: `ASSISTANT_ENABLED` (strictly `true` or `false`, validated in `src/features/assistant/application/availability.ts`) is captured at build time. Unset or false removes the launcher and returns 404 for `/assistant` and `/es/assistant`. Credentials stay out of URLs and `localStorage`, and the backoffice receives no visitor transcript ([native assistant](../explanation/native-assistant.md)).

### Consequences

- Good: Changing the flag on an existing build is not a rollout, which prevents silent activation.
- Good: The disabled path is tested as its own build.
- Bad: Activation needs a rebuild and deploy.
- Bad: Two CI builds (enabled suite and disabled Hostinger build).

### Confirmation

`tests/unit/assistant-availability.test.ts` pins flag parsing; `tests/rollout/assistant-disabled.spec.ts` (`npm run test:assistant-disabled`, `playwright.rollout.config.ts`) and `tools/smoke-test.ts` verify the disabled build; `tests/unit/assistant-boundaries.test.ts` checks the boundary rules.

## More information

Related: [native assistant](../explanation/native-assistant.md).
