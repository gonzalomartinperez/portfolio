---
name: refresh-contract
description: Use when the assistant API contract snapshot in contracts/assistant-api must be refreshed to a new API revision with SHA-256 hashes, regenerated types and the consumer compile. Not for changing assistant UI behavior, the API repository itself, or enabling the assistant.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Refresh Contract

The snapshot is imported from the separately owned `portfolio-assistant-api` repository. Use files and a
revision SHA the owner or task provides locally; make no network calls to fetch them and never touch
that repository, credentials or the live API. `ASSISTANT_ENABLED` stays unset.

## Checklist

- [ ] Source revision (full commit SHA) and the files to import are provided.
- [ ] `openapi.json`, `sse.schema.json`, `sse.examples.json` replaced; `types.d.ts` regenerated, never hand-edited.
- [ ] `source.json` has the new `api_commit`, `contract_snapshot` and four SHA-256 values.
- [ ] Contract check, consumer compile and assistant tests pass.
- [ ] Generated drift is explained.

## Steps

1. Copy the provided files over `contracts/assistant-api/` (the product-event and product-interaction
   files are portfolio-owned analytics contracts; leave them unless asked).
2. Regenerate types: `npm run contract:generate`. It runs `npm ci` for `tools/api-contract` with `--prefer-offline`;
   if the cache lacks the packages and it needs the network, stop and report.
3. Hash the artifacts: `sha256sum contracts/assistant-api/{openapi.json,sse.schema.json,sse.examples.json,types.d.ts}`.
4. Update `contracts/assistant-api/source.json`: `api_commit`, `contract_snapshot`, `openapi_sha256`,
   `sse_sha256`, `sse_examples_sha256`, `types_sha256`; keep `generator` unless the tool changed.
5. Verify:

```bash
npm run test:assistant-contract
npm run typecheck:assistant
npm run typecheck
npm run test:assistant
git diff --stat contracts/
```

6. Review `git diff contracts/assistant-api/types.d.ts` for breaking changes; adapt consumers in
   `src/features/assistant/` in the same change, or list them for `implement-task`. Update
   [native assistant](../../../docs/explanation/native-assistant.md) only if behavior documented there changed.

## Verify, fix, re-verify

A hash mismatch means step 3 or 4 is stale: rehash and rewrite. A compile error is a consumer change:
fix and rerun all of step 5. Do not edit a hash to match an artifact you did not regenerate.

## Output template

```text
API commit: <old> -> <new>   Files replaced: <list>
Hashes updated: openapi, sse, sse examples, types   Generator: <name version>
Checks: <command> -> result   Breaking type changes: <list | none>   Consumers changed: <files>
```
