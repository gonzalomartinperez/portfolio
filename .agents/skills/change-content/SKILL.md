---
name: change-content
description: Use when editing bilingual site copy, facts, catalog entries or CV-linked content under content/ from an approved source, keeping EN and ES parity and the editorial guide. Not for the full M6 copy refresh (refresh-copy), layout or token changes, or inventing claims and metrics.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Change Content

Public site: no private career material, no invented claims, employers or metrics, and nothing outside
the approved facts. The approved source is `content/cv-public.json` (the public CV projection) and the
task's own supplied text. Ask when a fact has no source.

## Checklist

- [ ] Every new or changed fact has a named approved source.
- [ ] `content/en/` and `content/es/` change together with the same keys.
- [ ] US English and neutral Latin American Spanish per the [editorial guide](../../../docs/reference/editorial-guidelines.md).
- [ ] Generated outputs (CV, identity, documents) regenerated, not hand-edited.
- [ ] Numbers match the facts-to-site test mappings.

## Steps

1. Read [public content](../../../docs/reference/public-content.md) and `content/types.ts`; locate the entry with
   `grep -rn "<phrase>" content`.
2. Edit EN and ES entries together; keep keys and identifiers identical across locales.
3. New figures: add the mapping in `tests/unit/facts-sync.test.ts` so the numeral is checked against `content/cv-public.json`.
4. Run:

```bash
npm run test:content
npm run test:spelling
npm run test:identity
npm run test:documents
npm run cv:sync:check
npx biome check content
```

5. Rendered effect: after `npm run build`, `npm run test:rendered` (SEO, JSON-LD, hreflang) and, for
   layout-affecting copy, check both locales at 390 and 1280 px for wrapping.
6. New technical words go to `config/cspell-words.txt`; do not disable the check.

## Verify, fix, re-verify

Fix the first failing command and rerun the list from there. Parity or facts failures are content bugs:
correct the copy, never the test. If a fact cannot be sourced, remove the claim and report it.

## Output template

```text
Entries: <files/keys>  Source per fact: <fact -> source>
Parity EN/ES: pass|fail   Editorial check: <notes>
Checks: <command> -> result   Unsourced items removed/asked: <list>
```
