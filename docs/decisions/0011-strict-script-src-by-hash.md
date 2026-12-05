---
status: accepted # proposed | accepted | rejected | deprecated | superseded by ADR-NNNN
date: 2026-12-05
decision-makers: Gonzalo Martin Perez
---

# Strict `script-src` by per-page hashes, generated after the build, Report-Only first

## Context and problem statement

The site ships a Content-Security-Policy with only non-script directives (`base-uri`, `form-action`, `frame-ancestors`, `object-src`, `upgrade-insecure-requests`). `script-src` is absent because Next.js emits inline scripts for hydration, and the documented nonce approach would force every route to render per request, which this statically prerendered site rejects (PF-D25, audit finding F18). Can a strict `script-src` be added without losing static prerendering?

## Decision drivers

- Keep every route statically prerendered (no per-request rendering, no server dependency on the Hostinger host).
- A strict policy must not break hydration, the theme bootstrap or the JSON-LD blocks.
- Roll out without risk: observe violations before enforcing.
- No change to the build that cannot be verified by a test.

## Considered options

- Nonce-based `script-src` with `'strict-dynamic'` (the documented Next.js route).
- Hash-based `script-src`, hashes computed from the prerendered HTML after the build.
- `'unsafe-inline'` (keeps the current behaviour, gives no script protection).
- Keep the status quo (no `script-src`).

## Decision outcome

Chosen option: "Hash-based `script-src`, hashes computed from the prerendered HTML after the build", introduced as `Content-Security-Policy-Report-Only` first and enforced only after a soak period with no reports. Nonces stay rejected because they need a fresh value per response.

Measured on 2026-12-05 against a production build of `develop` (`node tools/csp-inline-scripts.ts`):

| Measure | Result |
|---|---|
| Prerendered pages | 22 |
| Inline `<script>` tags | 92 |
| Distinct hashes | 31 |
| Hashes shared by every page | 3 (theme bootstrap, Next.js flight bootstrap, JSON-LD identity) |
| Page-unique hashes | 28 (flight payload chunks, 1.44 MB of script text in total) |
| Hashes one page would list | 3 shared plus 1 or 2 of its own |

A per-route header with about five `sha256-` sources is small. The cost is that hashes change with every build, so they must be produced after `next build`.

Implemented in PF-M4-6b. `next.config.mjs` `headers()` runs before prerendering, so it cannot know the hashes. The host runs `npm run build` then `next start` (no `output: "standalone"`, no custom server; `docs/how-to/deploy-hostinger.md`), and `next start` loads its header rules from `.next/routes-manifest.json`. `npm run build` therefore chains `node tools/csp-report-only.ts` after `next build`: it hashes every prerendered page and appends one `Content-Security-Policy-Report-Only: script-src 'self' 'sha256-...'` rule per route to that manifest, then fails the build if any inline script is not covered. Verified with `next start`: `/`, `/es` and `/work/pequeverso` answer with their own policy next to the unchanged enforcing policy. Measured on a production build: 20 routes, largest header 395 bytes. There is no `report-uri`/`report-to` (the site has no collector), so violations show in the browser console only.

### Consequences

- Good: a real script policy for a static site, with violations visible before enforcement.
- Good: no per-request rendering; the host keeps serving prerendered files.
- Bad: a post-build step that depends on how Next.js writes its header manifest, so it must be re-verified on each Next.js upgrade.
- Bad: `_not-found` and `_global-error` answer arbitrary URLs, so no route rule can name them; they get no Report-Only policy. A standalone or static-export deployment would not read the patched manifest.
- Bad: the rules exist only for builds run through `npm run build`; a bare `next build` ships the enforcing policy alone.
- Bad: inline styles are not covered by this decision (`style-src` stays out of scope).

### Confirmation

`tools/csp-inline-scripts.ts` reproduces the table above from any production build, and `tests/unit/csp-inline-scripts.test.ts` pins how hashes and script kinds are computed. `tools/csp-report-only.ts` (tested in `tests/unit/csp-report-only.test.ts`) fails the build on an uncovered inline script, and `tests/integration/budget.test.ts` re-checks the real build output in the budget step. Enforcing is a separate decision after a soak period with no violations.

## Pros and cons of the options

### Nonce-based with `'strict-dynamic'`

- Good, because it is the documented Next.js approach and survives script changes without a build step.
- Bad, because every route must render per request, which removes static prerendering.

### Hash-based, computed after the build

- Good, because routes stay static and the policy is exact.
- Bad, because it needs a post-build step and a coverage check.

### `'unsafe-inline'`

- Good, because nothing breaks.
- Bad, because it gives no protection against injected inline scripts.

### Status quo

- Good, because it costs nothing.
- Bad, because the audit finding F18 stays open.

## More information

PF-D25 in the master plan README, audit finding F18, `next.config.mjs` (current header policy), ADR 0010 style of record for measured spikes.
