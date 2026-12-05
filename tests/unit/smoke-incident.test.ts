import assert from "node:assert/strict";
import { test } from "vitest";
import {
  decideIncident,
  type IncidentState,
  initialState,
  parseState,
  renderBody,
} from "../../tools/smoke-incident.ts";

const now = "2026-11-14T10:00:00.000Z";
const open: IncidentState = { streak: 3, incident: "open", since: now };

test("counts failures silently below the threshold", () => {
  assert.deepEqual(decideIncident(initialState, "fail", now), {
    action: "none",
    next: { streak: 1, incident: "none" },
  });
  assert.equal(decideIncident({ streak: 1, incident: "none" }, "fail", now).action, "none");
});

test("opens the incident when the streak reaches three", () => {
  assert.deepEqual(decideIncident({ streak: 2, incident: "none" }, "fail", now), {
    action: "open",
    next: { streak: 3, incident: "open", since: now },
  });
});

test("retries opening on later runs until the state is persisted", () => {
  // The first attempt failed, so the stored state is unchanged and the next run opens again.
  const stored = { streak: 2, incident: "none" } as const;
  assert.equal(decideIncident(stored, "fail", now).action, "open");
  assert.equal(decideIncident({ streak: 3, incident: "none" }, "fail", now).action, "open");
});

test("stays quiet while an incident continues and keeps the first timestamp", () => {
  const outcome = decideIncident(open, "fail", "2026-11-14T11:00:00.000Z");
  assert.deepEqual(outcome, { action: "none", next: { ...open, streak: 4 } });
});

test("a manually closed issue is not reopened during the incident", () => {
  // The action does not depend on the issue state: an open incident never reopens itself.
  assert.equal(decideIncident({ ...open, streak: 7 }, "fail", now).action, "none");
});

test("recovery closes an open incident and resets the state", () => {
  assert.deepEqual(decideIncident(open, "pass", now), { action: "close", next: initialState });
});

test("a pass without an incident only resets the streak", () => {
  assert.deepEqual(decideIncident({ streak: 2, incident: "none" }, "pass", now), {
    action: "none",
    next: initialState,
  });
});

test("after recovery a new streak can open a new incident", () => {
  const recovered = decideIncident(open, "pass", now).next;
  let state = recovered;
  for (const expected of ["none", "none", "open"]) {
    const outcome = decideIncident(state, "fail", now);
    assert.equal(outcome.action, expected);
    state = outcome.next;
  }
});

test("round-trips the hidden marker and survives malformed bodies", () => {
  const body = renderBody("Tracker for the synthetic smoke.", open);
  assert.deepEqual(parseState(body), open);
  assert.equal(parseState(renderBody(body, initialState)).streak, 0);
  assert.equal(body.match(/smoke-state/g)?.length, 1);
  for (const bad of ["", "<!-- smoke-state {nope} -->", '<!-- smoke-state {"streak":-1} -->']) {
    assert.deepEqual(parseState(bad), initialState);
  }
});
