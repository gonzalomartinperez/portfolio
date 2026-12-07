---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-07
decision-makers: Gonzalo Martin Perez
---

# Styling: owned shadcn/ui primitives with Tailwind utilities, CSS Modules for page geometry and motion

## Context and problem statement

The site needs a consistent control vocabulary and bespoke page geometry, identity and motion (PF-D18). Which layers own which styling concern?

## Decision drivers

- Accessible controls without a third-party runtime theme layer.
- Custom layout and motion must stay readable and tree-shaken per route.
- One place for design values so the Instrument blue identity stays consistent.

## Considered options

- Tailwind utilities everywhere.
- CSS Modules everywhere.
- Owned shadcn/ui primitives with Tailwind and `cn` (tailwind-merge) for controls, CSS Modules for page geometry, identity and custom motion.

## Decision outcome

Chosen option: the split. Controls come from owned shadcn/ui primitives styled with Tailwind 4 utilities merged through `src/shared/styles/cn.ts`; CSS Modules keep page geometry and custom motion, as stated in [AGENTS.md](../../AGENTS.md) and [the design system](../explanation/design-system.md). The token pipeline that removes remaining literals is PF-M4-5 and will get its own record.

### Consequences

- Good: Primitives are owned code, so there is no vendor upgrade surface.
- Good: Page-specific CSS stays next to its view.
- Bad: Two styling mechanisms to learn.
- Bad: Literals in CSS Modules are not yet machine-checked; the planned guard G8 is not implemented.

### Confirmation

`tests/unit/ink-theme.test.ts` and `tests/unit/font-budget.test.ts` pin theme and font behaviour, and `tests/browser/shadcn-controls.spec.ts` exercises the primitives in a real browser. Dependencies `tailwindcss`, `@tailwindcss/postcss` and `tailwind-merge` are exact-pinned in `package.json`.

## More information

Related: [design system](../explanation/design-system.md), [target state](../master-plan/target-state.md#8-adrs-to-write-madr-4-docsdecisions).
