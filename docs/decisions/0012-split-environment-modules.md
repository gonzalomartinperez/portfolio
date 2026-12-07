---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Read `process.env` only in two modules, one server-only and one browser-safe

## Context and problem statement

Guard rule G6 says `process.env` is read in one module. A single `config/env.ts` imported by the client assistant entry would pull server-only names and the build-info literals into a client chunk. How is `process.env` confined without leaking server values to the browser?

## Decision drivers

- A client module must never carry server names, build-info values or `server-only` code.
- Next.js replaces `NEXT_PUBLIC_*` values at build time only when they are static member expressions.
- The rule has to be checkable by the architecture guard.

## Considered options

- One `config/env.ts` read by server and client code.
- `config/env.server.ts` (`import "server-only"`) and `config/env.public.ts` (`NEXT_PUBLIC_*` only).
- Read `process.env` where needed and rely on review.

## Decision outcome

Chosen option: "two modules", because the split makes a server value in a client chunk a build and guard failure instead of a review finding.

### Consequences

- Good: client code can import only `env.public.ts`; `env.server.ts` carries `server-only`.
- Good: G6 is a text rule with a fixture per spelling (`process.env`, `process["env"]`, destructuring).
- Bad: a new variable needs a deliberate choice of file.

### Confirmation

`tools/architecture-policy.ts` (`sourceRuleViolations`, `clientReachViolation`) and the negative fixtures `g6-process-env` and `g6-client-env-server` in `tests/unit/architecture.test.ts`, run by `npm run test:architecture`. The guard also requires `import "server-only"` in `env.server.ts` and only `NEXT_PUBLIC_` names in `env.public.ts`.

## Pros and cons of the options

### One `config/env.ts`

- Good, because there is one file.
- Bad, because the client entry reaches server names and build-info values.

### Two modules

- Good, because the boundary is enforced by the module graph.
- Bad, because there are two places to look.

### Review only

- Bad, because it does not fail when someone adds a read.

## More information

[Target state, dependency rules](../master-plan/target-state.md#3-dependency-rules-and-guard); G5 and G9 transitional exceptions are recorded there.
