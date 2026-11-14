import assert from "node:assert/strict";
import { test } from "vitest";
import {
  fullWidgetMatrix,
  launcherStates,
  panelStates,
  prunedWidgetMatrix,
  widgetLocales,
  widgetViewports,
} from "../browser/widget-matrix.ts";
import {
  frame,
  planScenario,
  RATE_LIMIT_RETRY_AFTER_S,
  SLOW_TTFT_MS,
  scenarioNames,
  VERY_SLOW_TTFT_MS,
} from "../helpers/sse-scenarios.ts";
import { blockingViolations } from "../helpers/widget-axe.ts";

const message = { content: "Gonzalo builds software with clear architecture.", citations: [] };

function events(body: string) {
  return body
    .split("\n\n")
    .filter(Boolean)
    .map((chunk) => {
      const [, name, data] = /^event: (.+)\ndata: ([\s\S]+)$/.exec(chunk) ?? [];
      return { name, data: JSON.parse(data ?? "null") };
    });
}

test("frames are well-formed SSE with ordered sequences", () => {
  const parsed = events(planScenario("normal", message).body);
  assert.deepEqual(
    parsed.map((event) => event.name),
    ["run.started", "message.delta", "message.completed", "run.completed"],
  );
  assert.deepEqual(
    parsed.map((event) => event.data.sequence),
    [0, 1, 2, 3],
  );
  assert.ok(frame("run.started", 0, {}).endsWith("\n\n"));
});

test("every scenario is planned and pacing matches the plan", () => {
  const plans = Object.fromEntries(
    scenarioNames.map((name) => [name, planScenario(name, message)]),
  );
  assert.equal(plans.normal?.delayMs, 0);
  assert.equal(plans["slow-ttft"]?.delayMs, SLOW_TTFT_MS);
  assert.equal(plans["very-slow-ttft"]?.delayMs, VERY_SLOW_TTFT_MS);
  assert.equal(SLOW_TTFT_MS, 8_000);
  assert.equal(VERY_SLOW_TTFT_MS, 25_000);
});

test("stall holds and cut ends early, neither with a terminal event", () => {
  for (const name of ["stall", "cut"] as const) {
    const plan = planScenario(name, message);
    assert.equal(plan.terminal, false);
    assert.equal(plan.status, 200);
    assert.ok(!plan.body.includes("run.completed"));
    assert.ok(plan.body.includes("message.delta"));
  }
  assert.equal(planScenario("stall", message).hold, true);
  assert.equal(planScenario("cut", message).hold, false);
});

test("429 carries Retry-After and offline aborts the request", () => {
  const limited = planScenario("rate-limited", message);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers["Retry-After"], String(RATE_LIMIT_RETRY_AFTER_S));
  assert.equal(limited.contentType, "application/json");
  const offline = planScenario("offline", message);
  assert.equal(offline.abort, "internetdisconnected");
  assert.equal(offline.body, "");
});

test("full widget matrix is 22 states x 2 themes x 7 viewports x 2 locales", () => {
  assert.equal(launcherStates.length + panelStates.length, 22);
  assert.equal(widgetViewports.length, 7);
  assert.equal(widgetLocales.length, 2);
  assert.equal(fullWidgetMatrix().length, 22 * 2 * 7 * 2);
  assert.equal(new Set(fullWidgetMatrix().map((item) => item.name)).size, 616);
});

test("pruned matrix stays small, unique and covers every state, viewport, theme and locale", () => {
  const pruned = prunedWidgetMatrix();
  assert.equal(pruned.length, 130);
  assert.equal(new Set(pruned.map((item) => item.name)).size, pruned.length);
  assert.equal(new Set(pruned.map((item) => item.state)).size, 22);
  assert.equal(new Set(pruned.map((item) => item.viewport.name)).size, 7);
  assert.deepEqual([...new Set(pruned.map((item) => item.theme))].sort(), ["dark", "light"]);
  assert.deepEqual([...new Set(pruned.map((item) => item.locale))].sort(), ["en", "es"]);
  const landscape = widgetViewports.find((item) => item.name === "568-landscape");
  assert.deepEqual([landscape?.width, landscape?.height], [568, 320]);
});

test("axe runner keeps only serious and critical violations", () => {
  const kept = blockingViolations([
    { id: "a", impact: "minor" },
    { id: "b", impact: "serious" },
    { id: "c", impact: "critical" },
    { id: "d", impact: null },
  ]);
  assert.deepEqual(
    kept.map((item) => item.id),
    ["b", "c"],
  );
});
