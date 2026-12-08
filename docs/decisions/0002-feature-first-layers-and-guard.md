---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Feature-first layers enforced by an AST import guard

## Context and problem statement

The source tree is organised as `app`, `views`, `shell`, `features/<feature>/{domain,application,adapters,presentation}`, `shared`, `content` and `config` (PF-D6, PF-D28). A convention in prose drifts, so the question is how the dependency direction is kept true as agents and people add code.

## Decision drivers

- Dependencies must point inward: domain imports nothing from the outer layers.
- A feature reaches another feature only through a registered public entry.
- The rule must fail in CI with a readable message, not rely on review.

## Considered options

- Prose rules in AGENTS.md only.
- ESLint import plugin boundaries.
- A repository-owned guard that parses every source file with an AST and checks it against a registry (`tools/architecture-policy.ts`).

## Decision outcome

Chosen option: the repository-owned AST guard. `tools/architecture.ts` parses imports with `@babel/parser` and `tools/architecture-policy.ts` holds the registered feature layers, public entries, shared capabilities and content paths. The module contract is documented in [the architecture overview](../architecture/overview.md#source-module-contract).

### Consequences

- Good: A violation fails `npm run test:architecture` with the offending import.
- Good: New roots or entries must be registered, so structure changes are explicit in the diff.
- Bad: The policy file is itself code to maintain and has a mutation scope.
- Bad: Registering a new public entry takes one extra edit.

### Confirmation

`npm run test:architecture` runs `tests/unit/architecture.test.ts` (fixtures for each rejected import and placement) and `node tools/architecture.ts` against the real tree; `tests/unit/architecture-policy.test.ts` pins the registry. `tools/architecture-policy.ts` is in the mutation `mutate` list of `stryker.config.json`.

## More information

Related: [ADR 0001](0001-site-architecture-parity.md), [engineering standards](../reference/engineering-standards.md#architecture-contract).
