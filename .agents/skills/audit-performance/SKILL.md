---
name: audit-performance
description: Use when measuring performance with the Lighthouse gate, bundle budgets and frame-time lanes, or attributing a regression to a chunk or scene change. Not for implementing optimizations without a request, accessibility audits, or animation design (use animate-scene).
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Audit Performance

Measure a local production build on an owned port; never the live site. Run one measurement lane at a
time (shared host noise ruins frame data). Never raise a budget or ratchet to hide a regression.

## Checklist

- [ ] Same source SHA, build and conditions (WebGL software or `no3d` lane) recorded.
- [ ] Budgets from `docs/master-plan/testing.md` and ratchets in `ratchets/` compared.
- [ ] Transfer budgets and per-chunk attribution checked.
- [ ] Frame-time lanes run for scene changes.
- [ ] Median of repeated runs, not one sample.

## Steps

1. `npm run build` (this writes `.next/scene-budget.json` through the scene budget plugin).
2. Transfer and bundle budgets: `npm run test:budget`; compare per-route JavaScript with
   `docs/master-plan/audit/bundle-per-route.txt`.
3. Lighthouse gate: `npm run test:lighthouse` (median of N runs per route and lane; `no3d` is the stable
   CI lane, default lane uses SwiftShader and inflates TBT). Read the header of `tools/lighthouse-gate.ts`
   for lanes and warn mode.
4. Frame time: `npx playwright test --config playwright.fluidity.config.ts` (desktop, no retries); the
   decision logic and thresholds are in `tools/fluidity-budget.ts` and `ratchets/fluidity.json`.
   GPU proxy lane: `playwright.gpu-proxy.config.ts` (`tools/gpu-proxy.ts`).
5. Widgets: `npm run test:widget-gates`.
6. Attribute: diff the chunk sizes against the previous build, then use the chrome-devtools MCP
   (`performance_start_trace`, `lighthouse_audit`) on the isolated Chromium for long tasks and LoAF.
7. Compare with the ratchet: `npm run test:ratchets`.

## Verify, fix, re-verify

Repeat a surprising number before claiming a regression. After any change, rebuild and rerun the same
lane; improvements are proposed to the ratchet in a separate PR with the recorded numbers.

## Output template

```text
SHA: <sha>  Lane: <default|no3d|fluidity>  Runs: <n>  Host load: <note>
Route | Metric | Median | Budget | Ratchet | Status
Chunk delta: <chunk +/- KiB>   Frame p95/p99: <ms>   LoAF>100ms: <n>
Cause: <verified|hypothesis>   Not measured: <real devices, GPU>
```
