---
name: audit-accessibility
description: Use when auditing routes for accessibility with axe plus keyboard, 200% zoom, target size and reduced-motion checks across both themes and locales. Not for reviewing a code diff (use review-change), visual polish (use audit-visual), or fixing without a request.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Audit Accessibility

Automated axe findings are a floor, not a verdict; keyboard behavior needs real key presses. Never
weaken `ratchets/a11y.json` to pass.

## Checklist

- [ ] Local production build; both locales, both themes, widths 390 and 1280.
- [ ] axe serious and critical violations at zero, others recorded.
- [ ] Keyboard: tab order, visible focus, Escape and arrow behavior, no trap; tab stops to the primary CTA counted.
- [ ] 200% zoom and 320 px reflow without horizontal scroll.
- [ ] Target size at least 24 px; focus not obscured.
- [ ] Reduced motion honored; no motion-only information.

## Steps

1. `npm run build`, serve on an owned port as in `audit-visual` step 1.
2. axe matrix: `BROWSER_TEST_PORT=<port> SITE_TEST_ORIGIN=http://127.0.0.1:<port> npx playwright test accessibility --project=desktop`
   (`tests/browser/accessibility.spec.ts`, ratchet via `tests/helpers/a11y-ratchet.ts`).
3. Keyboard and focus: `npx playwright test keyboard mobile-navigation shadcn-controls --project=desktop`.
4. Reduced motion: `page.emulateMedia({ reducedMotion: "reduce" })` as the accessibility spec does; check
   hero, carousel and solar scene fall back without losing content.
5. Zoom and target size: set viewport 640x400 (200% of 1280) and 320 wide; measure interactive element
   boxes with `locator.boundingBox()`.
6. Read names, roles and landmarks from `locator.ariaSnapshot()` in both locales. Assistant widget
   cases use `tests/helpers/assistant-fixture.ts`.
7. Report each failure with WCAG criterion, selector, route, theme and locale.

## Verify, fix, re-verify

When fixes are requested, change the component, rerun the failing spec and the full accessibility spec.
A pass in one locale or theme does not clear the others. Record the new maximum only through the ratchet helper.

## Output template

```text
Build: <sha>  Matrix: <routes x locales x themes x widths>
axe: critical <n> serious <n> moderate <n> minor <n>   Tab stops to CTA: <n>
Failure: <WCAG id> <route> <theme>/<locale> <selector> - <fix>
Zoom/target/reduced-motion: <pass|fail with evidence>   Not verified: <screen readers, devices>
```
