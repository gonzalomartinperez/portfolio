import { readFileSync, writeFileSync } from "node:fs";

export type IncidentState = { streak: number; incident: "open" | "none"; since?: string };
export type Probe = "pass" | "fail";
export type Action = "none" | "open" | "close";
export type Outcome = { action: Action; next: IncidentState };

export const initialState: IncidentState = { streak: 0, incident: "none" };
const marker = /<!-- smoke-state (\{[^\n]*?\}) -->/;

/** Reads the hidden state marker; anything malformed falls back to a clean state. */
export function parseState(body: string): IncidentState {
  try {
    const value = JSON.parse(body.match(marker)?.[1] ?? "") as Partial<IncidentState>;
    const streak = value.streak;
    if (!Number.isInteger(streak) || (streak as number) < 0) return { ...initialState };
    if (value.incident !== "open" && value.incident !== "none") return { ...initialState };
    const since = typeof value.since === "string" ? { since: value.since } : {};
    return { streak: streak as number, incident: value.incident, ...since };
  } catch {
    return { ...initialState };
  }
}

/** Replaces (or appends) the hidden marker. Body edits are silent, unlike comments. */
export function renderBody(body: string, state: IncidentState): string {
  const line = `<!-- smoke-state ${JSON.stringify(state)} -->`;
  return marker.test(body) ? body.replace(marker, line) : `${body.trimEnd()}\n\n${line}\n`;
}

/**
 * The incident state machine (OD-75: one issue, few emails). `action` must succeed before
 * `next` is persisted, so a failed post is retried by the next run with the old state.
 *
 * - fail: the streak grows; the first time it reaches the threshold without an incident the
 *   action is "open" (reopen or comment on the single issue). An incident that is already
 *   open stays open even if the owner closed the issue: it is not reopened until a recovery.
 * - pass: the streak resets; an open incident resolves with "close" (the workflow closes the
 *   issue only if it is still open).
 */
export function decideIncident(
  state: IncidentState,
  probe: Probe,
  now: string,
  threshold = 3,
): Outcome {
  if (probe === "pass") {
    return { action: state.incident === "open" ? "close" : "none", next: { ...initialState } };
  }
  const streak = state.streak + 1;
  if (state.incident === "open") return { action: "none", next: { ...state, streak } };
  if (streak >= threshold)
    return { action: "open", next: { streak, incident: "open", since: now } };
  return { action: "none", next: { streak, incident: "none" } };
}

if (import.meta.main) {
  const [probe, bodyFile, outFile] = process.argv.slice(2);
  if ((probe !== "pass" && probe !== "fail") || !bodyFile || !outFile)
    throw new Error("usage: <pass|fail> <body-file> <next-body-file>");
  const body = readFileSync(bodyFile, "utf8");
  const { action, next } = decideIncident(parseState(body), probe, new Date().toISOString());
  writeFileSync(outFile, renderBody(body, next));
  console.log(action);
}
