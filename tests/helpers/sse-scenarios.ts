// Pure SSE scenario planner for the assistant widget (PF-M2-W). No Playwright imports, so unit
// tests can pin every pacing decision. `assistant-fixture.ts` turns a plan into a route response.
// Pacing is expressed as data (delay before the response, hold, abort); browser-side timers such as
// the 8 s and 25 s slow-TTFT labels are driven by `page.clock` in the specs.

export const ids = {
  conversation: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  run: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  message: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
} as const;
export const fixtureDate = "2026-10-04T00:00:00Z";

export const SLOW_TTFT_MS = 8_000;
export const VERY_SLOW_TTFT_MS = 25_000;
export const RATE_LIMIT_RETRY_AFTER_S = 30;

export const scenarioNames = [
  "normal",
  "slow-ttft",
  "very-slow-ttft",
  "stall",
  "cut",
  "rate-limited",
  "offline",
] as const;
export type ScenarioName = (typeof scenarioNames)[number];

export function frame(type: string, sequence: number, payload: object) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, schema_version: "1", run_id: ids.run, conversation_id: ids.conversation, sequence, timestamp: fixtureDate, payload })}\n\n`;
}

export type StreamPlan = {
  readonly name: string;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  /** Milliseconds to wait before answering (time to first byte). */
  readonly delayMs: number;
  /** JSON error body, or the SSE text when `contentType` is text/event-stream. */
  readonly body: string;
  readonly contentType: "application/json" | "text/event-stream";
  /** Never answer until released: a stalled stream. */
  readonly hold: boolean;
  /** Abort the request with this network error code instead of answering. */
  readonly abort: "internetdisconnected" | null;
  /** True when the body ends with a terminal event (`run.completed`). */
  readonly terminal: boolean;
};

export type CompletedMessage = {
  readonly content: string;
  readonly citations: readonly object[];
  readonly blocks?: readonly object[];
};

export function streamBody(message: CompletedMessage, complete: boolean) {
  return (
    frame("run.started", 0, {}) +
    frame("message.delta", 1, { text: message.content.slice(0, 24) }) +
    (complete
      ? frame("message.completed", 2, {
          message_id: ids.message,
          content: message.content,
          citations: message.citations,
          ...(message.blocks ? { blocks: message.blocks } : {}),
        }) + frame("run.completed", 3, {})
      : "")
  );
}

const base = {
  status: 200,
  headers: { "X-Run-ID": ids.run },
  contentType: "text/event-stream",
  hold: false,
  abort: null,
  delayMs: 0,
  terminal: true,
} as const;

export function planScenario(name: ScenarioName, message: CompletedMessage): StreamPlan {
  const full = streamBody(message, true);
  switch (name) {
    case "normal":
      return { ...base, name, body: full };
    case "slow-ttft":
      return { ...base, name, body: full, delayMs: SLOW_TTFT_MS };
    case "very-slow-ttft":
      return { ...base, name, body: full, delayMs: VERY_SLOW_TTFT_MS };
    case "stall":
      return { ...base, name, body: streamBody(message, false), hold: true, terminal: false };
    case "cut":
      // Early EOF after the first delta: no terminal event, the connection simply ends.
      return { ...base, name, body: streamBody(message, false), terminal: false };
    case "rate-limited":
      return {
        ...base,
        name,
        status: 429,
        headers: { "Retry-After": String(RATE_LIMIT_RETRY_AFTER_S) },
        contentType: "application/json",
        body: JSON.stringify({ code: "rate_limited" }),
        terminal: false,
      };
    case "offline":
      return { ...base, name, body: "", abort: "internetdisconnected", terminal: false };
  }
}
