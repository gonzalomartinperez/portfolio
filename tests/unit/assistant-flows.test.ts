import assert from "node:assert/strict";
import { test } from "vitest";
import { createAssistant } from "../../src/features/assistant/application/assistant.ts";
import {
  AssistantError,
  type AssistantTransport,
} from "../../src/features/assistant/application/ports.ts";
import type { Conversation, Message } from "../../src/features/assistant/domain/models.ts";

const first: Conversation = { id: "c1", title: "One", created_at: "now", updated_at: "now" };
const second: Conversation = { id: "c2", title: "Two", created_at: "now", updated_at: "now" };
const answer: Message = {
  id: "a1",
  role: "assistant",
  content: "Answer",
  citations: [],
  created_at: "now",
};
function build(overrides: Partial<AssistantTransport> = {}) {
  const calls: string[] = [];
  const api: AssistantTransport = {
    session: async () => ({ retention_days: 7 }),
    conversations: async () => [first, second],
    messages: async (id) => {
      calls.push(`messages:${id}`);
      return [answer];
    },
    createConversation: async () => {
      calls.push("create");
      return second;
    },
    renameConversation: async (id, title) => {
      calls.push(`rename:${id}:${title}`);
    },
    deleteConversation: async (id) => {
      calls.push(`delete:${id}`);
    },
    feedback: async (id, rating) => {
      calls.push(`feedback:${id}:${rating}`);
    },
    cancelRun: async (id) => {
      calls.push(`cancel:${id}`);
    },
    send: async (_id, _text, _locale, _signal, progress) => {
      progress({ kind: "started", runId: "run" });
      progress({ kind: "delta", text: "Hel" });
      progress({ kind: "delta", text: "lo" });
      progress({ kind: "answer", message: answer });
      progress({ kind: "completed" });
    },
    ...overrides,
  };
  const app = createAssistant(api, { id: () => "key", now: () => "now" });
  return { app, calls };
}

test("subscribe notifies until unsubscribed; dispose drops listeners and blocks publishing", async () => {
  const { app } = build();
  let notified = 0;
  const off = app.subscribe(() => notified++);
  await app.initialize();
  assert.ok(notified > 0);
  off();
  const before = notified;
  await app.selectConversation(null);
  assert.equal(notified, before);
  app.subscribe(() => notified++);
  app.dispose();
  const state = app.getSnapshot();
  await app.selectConversation("c1");
  assert.equal(app.getSnapshot(), state);
  assert.equal(notified, before);
});

test("initialize loads the list, retention and selects the first conversation's history", async () => {
  const { app, calls } = build();
  await app.initialize();
  const state = app.getSnapshot();
  assert.deepEqual(state.items, [first, second]);
  assert.equal(state.retentionDays, 7);
  assert.equal(state.active, "c1");
  assert.deepEqual(state.history, [answer]);
  assert.equal(state.historyLoading, false);
  assert.equal(state.notice, null);
  assert.deepEqual(calls, ["messages:c1"]);
  await app.initialize();
  assert.equal(app.getSnapshot().active, "c1");
});

test("initialize keeps the active conversation when it still exists and selects none when empty", async () => {
  const { app } = build();
  await app.initialize();
  await app.selectConversation("c2");
  await app.initialize();
  assert.equal(app.getSnapshot().active, "c2");
  const empty = build({ conversations: async () => [] });
  await empty.app.initialize();
  assert.equal(empty.app.getSnapshot().active, null);
  assert.equal(empty.calls.length, 0);
});

test("initialize failures map to unavailable or expired with a notice", async () => {
  const down = build({
    session: async () => {
      throw new AssistantError("unavailable");
    },
  });
  await down.app.initialize();
  assert.deepEqual(down.app.getSnapshot().lifecycle, { kind: "unavailable" });
  assert.equal(down.app.getSnapshot().notice, "unavailable");
  const expired = build({
    conversations: async () => {
      throw new AssistantError("expired");
    },
  });
  await expired.app.initialize();
  assert.deepEqual(expired.app.getSnapshot().lifecycle, { kind: "expired" });
  assert.equal(expired.app.getSnapshot().notice, "expired");
  const odd = build({
    session: async () => {
      throw new Error("boom");
    },
  });
  await odd.app.initialize();
  assert.equal(odd.app.getSnapshot().notice, "unavailable");
  assert.deepEqual(odd.app.getSnapshot().lifecycle, { kind: "unavailable" });
});

test("a disposed run publishes nothing after initialize is aborted", async () => {
  const gate = Promise.withResolvers<void>();
  const { app } = build({
    session: async () => {
      await gate.promise;
      throw new AssistantError("unavailable");
    },
  });
  app.start();
  const pending = app.initialize();
  app.dispose();
  gate.resolve();
  await pending;
  assert.equal(app.getSnapshot().notice, null);
});

test("selecting a conversation loads history and reports failures", async () => {
  const { app } = build({
    messages: async (id) => {
      if (id === "bad") throw new AssistantError("unavailable");
      return [answer];
    },
  });
  await app.selectConversation("c1");
  assert.deepEqual(app.getSnapshot().history, [answer]);
  assert.equal(app.getSnapshot().historyLoading, false);
  await app.selectConversation("bad");
  assert.equal(app.getSnapshot().notice, "unavailable");
  assert.equal(app.getSnapshot().lifecycle.kind, "failure");
  assert.equal(app.getSnapshot().historyLoading, false);
  await app.selectConversation(null);
  assert.equal(app.getSnapshot().active, null);
  assert.deepEqual(app.getSnapshot().history, []);
  assert.equal(app.getSnapshot().notice, null);
});

test("a newer selection discards the older history response", async () => {
  const slow = Promise.withResolvers<Message[]>();
  const { app } = build({
    messages: async (id) => (id === "c1" ? slow.promise : [{ ...answer, id: "fast" }]),
  });
  const older = app.selectConversation("c1");
  assert.equal(app.getSnapshot().historyLoading, true);
  await app.selectConversation("c2");
  slow.resolve([answer]);
  await older;
  assert.equal(app.getSnapshot().active, "c2");
  assert.deepEqual(
    app.getSnapshot().history.map((message) => message.id),
    ["fast"],
  );
  assert.equal(app.getSnapshot().historyLoading, false);
});

test("newChat before a session is a local reset; after a session it creates a conversation", async () => {
  const cold = build();
  await cold.app.newChat();
  assert.deepEqual(cold.calls, []);
  assert.equal(cold.app.getSnapshot().active, null);
  const { app, calls } = build();
  await app.initialize();
  calls.length = 0;
  await app.newChat();
  const state = app.getSnapshot();
  assert.deepEqual(calls, ["create", "messages:c2"]);
  assert.equal(state.active, "c2");
  assert.deepEqual(
    state.items.map((item) => item.id),
    ["c2", "c1", "c2"],
  );
  assert.deepEqual(state.lifecycle, { kind: "ready" });
  assert.equal(state.partial, null);
  assert.equal(state.mutation, false);
});

test("newChat failure surfaces the error and clears the mutation flag", async () => {
  const { app } = build({
    createConversation: async () => {
      throw new AssistantError("rejected");
    },
  });
  await app.initialize();
  await app.newChat();
  assert.equal(app.getSnapshot().notice, "rejected");
  assert.equal(app.getSnapshot().mutation, false);
});

test("remove drops the conversation, selects the next and clears its partial", async () => {
  const { app, calls } = build();
  await app.initialize();
  await app.remove("c1");
  const state = app.getSnapshot();
  assert.ok(calls.includes("delete:c1"));
  assert.deepEqual(state.items, [second]);
  assert.equal(state.active, "c2");
  await app.remove("c2");
  assert.equal(app.getSnapshot().active, null);
  assert.deepEqual(app.getSnapshot().items, []);
});

test("removing a background conversation keeps the active one", async () => {
  const { app } = build();
  await app.initialize();
  await app.remove("c2");
  assert.equal(app.getSnapshot().active, "c1");
  assert.deepEqual(app.getSnapshot().items, [first]);
});

test("rename trims, ignores blanks and updates only the target", async () => {
  const { app, calls } = build();
  await app.initialize();
  await app.rename("c1", "   ");
  assert.equal(
    calls.some((call) => call.startsWith("rename")),
    false,
  );
  await app.rename("c1", "  Public work ");
  assert.ok(calls.includes("rename:c1:Public work"));
  assert.deepEqual(
    app.getSnapshot().items.map((item) => item.title),
    ["Public work", "Two"],
  );
  assert.equal(app.getSnapshot().mutation, false);
});

test("rate stores the rating; failures set a notice and expiry changes the lifecycle", async () => {
  const { app, calls } = build();
  await app.initialize();
  await app.rate("a1", "up");
  assert.deepEqual(app.getSnapshot().ratings, { a1: "up" });
  assert.ok(calls.includes("feedback:a1:up"));
  const failing = build({
    feedback: async () => {
      throw new AssistantError("unavailable");
    },
  });
  await failing.app.initialize();
  await failing.app.rate("a1", "down");
  assert.equal(failing.app.getSnapshot().notice, "unavailable");
  assert.equal(failing.app.getSnapshot().lifecycle.kind, "ready");
  assert.deepEqual(failing.app.getSnapshot().ratings, {});
  const expired = build({
    feedback: async () => {
      throw new AssistantError("expired");
    },
  });
  await expired.app.initialize();
  await expired.app.rate("a1", "down");
  assert.equal(expired.app.getSnapshot().lifecycle.kind, "expired");
});

test("a rating failure for a conversation that is no longer active is ignored", async () => {
  const gate = Promise.withResolvers<void>();
  const { app } = build({
    feedback: async () => {
      await gate.promise;
      throw new AssistantError("unavailable");
    },
  });
  await app.initialize();
  const pending = app.rate("a1", "up");
  await app.selectConversation("c2");
  gate.resolve();
  await pending;
  assert.equal(app.getSnapshot().notice, null);
});

test("submit streams text, sets the user message and finishes with the saved history", async () => {
  const seen: string[] = [];
  const { app } = build({
    send: async (id, text, locale, _signal, progress, key) => {
      seen.push(`${id}|${text}|${locale}|${key}`);
      progress({ kind: "started", runId: "run" });
      progress({ kind: "delta", text: "Hel" });
      assert.equal(app.getSnapshot().partial?.content, "Hel");
      assert.equal(app.getSnapshot().lifecycle.kind, "streaming");
      progress({ kind: "delta", text: "lo" });
      assert.equal(app.getSnapshot().partial?.content, "Hello");
      progress({ kind: "answer", message: answer });
      progress({ kind: "completed" });
    },
  });
  await app.initialize();
  assert.equal(await app.submit("   ", "en"), false);
  assert.equal(await app.submit("  Why?  ", "es"), true);
  assert.deepEqual(seen, ["c1|Why?|es|key"]);
  const state = app.getSnapshot();
  assert.equal(state.lifecycle.kind, "completed");
  assert.equal(state.partial, null);
  assert.deepEqual(
    state.history.map((message) => message.role),
    ["assistant", "user", "assistant"],
  );
});

test("submit without an active conversation creates one and selects it", async () => {
  const { app, calls } = build({ conversations: async () => [] });
  app.start();
  await app.submit("Hi", "en");
  assert.ok(calls.includes("create"));
  const state = app.getSnapshot();
  assert.equal(state.active, "c2");
  assert.deepEqual(
    state.items.map((item) => item.id),
    ["c2"],
  );
  assert.equal(state.history.at(0)?.role, "assistant");
});

test("failed and missing terminals fail with the right reason", async () => {
  const failed = build({
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run" });
      progress({ kind: "failed", reason: "provider_unavailable" });
    },
  });
  await failed.app.initialize();
  await failed.app.submit("Q", "en");
  assert.equal(failed.app.getSnapshot().notice, "provider_unavailable");
  const bare = build({
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "failed" });
    },
  });
  await bare.app.initialize();
  await bare.app.submit("Q", "en");
  assert.equal(bare.app.getSnapshot().notice, "interrupted");
  const open = build({
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run" });
    },
  });
  await open.app.initialize();
  await open.app.submit("Q", "en");
  assert.equal(open.app.getSnapshot().notice, "interrupted");
  assert.equal(open.app.getSnapshot().lifecycle.kind, "failure");
  const plain = build({
    send: async () => {
      throw new Error("network");
    },
  });
  await plain.app.initialize();
  await plain.app.submit("Q", "en");
  assert.equal(plain.app.getSnapshot().notice, "interrupted");
});

test("cancelled terminal moves to cancelled; post-stream history failure only sets a notice", async () => {
  const cancelled = build({
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run" });
      progress({ kind: "cancelled" });
    },
  });
  await cancelled.app.initialize();
  await cancelled.app.submit("Q", "en");
  assert.equal(cancelled.app.getSnapshot().lifecycle.kind, "cancelled");
  let reads = 0;
  const flaky = build({
    messages: async () => {
      if (++reads > 1) throw new AssistantError("unavailable");
      return [];
    },
  });
  await flaky.app.initialize();
  await flaky.app.submit("Q", "en");
  assert.equal(flaky.app.getSnapshot().notice, "unavailable");
  assert.equal(flaky.app.getSnapshot().lifecycle.kind, "completed");
});

test("stop cancels the run remotely; a cancel failure is reported; stop without a run is a no-op", async () => {
  const gate = Promise.withResolvers<void>();
  const { app, calls } = build({
    send: async (_a, _b, _c, signal, progress) => {
      progress({ kind: "started", runId: "run-9" });
      await gate.promise;
      assert.ok(signal.aborted);
    },
  });
  await app.initialize();
  await app.stop();
  const pending = app.submit("Q", "en");
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await app.stop();
  await app.stop();
  gate.resolve();
  await pending;
  assert.equal(calls.filter((call) => call === "cancel:run-9").length, 1);
  assert.equal(app.getSnapshot().lifecycle.kind, "cancelled");
  const broken = Promise.withResolvers<void>();
  const bad = build({
    cancelRun: async () => {
      throw new AssistantError("unavailable");
    },
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run-9" });
      await broken.promise;
    },
  });
  await bad.app.initialize();
  const running = bad.app.submit("Q", "en");
  await new Promise((resolve) => setTimeout(resolve, 0));
  await bad.app.stop();
  broken.resolve();
  await running;
  assert.equal(bad.app.getSnapshot().notice, "interrupted");
});

test("recover re-initializes and clears a partial once its answer is saved", async () => {
  let saved: Message[] = [];
  const { app } = build({
    messages: async () => saved,
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run" });
      progress({ kind: "delta", text: "Part" });
      throw new AssistantError("interrupted");
    },
  });
  await app.initialize();
  await app.submit("Q", "en");
  assert.equal(app.getSnapshot().partial?.content, "Part");
  await app.recover();
  assert.equal(app.getSnapshot().partial?.content, "Part");
  saved = [answer];
  await app.recover();
  assert.equal(app.getSnapshot().partial, null);
});

test("recover does nothing while a generation or mutation is running", async () => {
  const gate = Promise.withResolvers<void>();
  let sessions = 0;
  const { app } = build({
    session: async () => {
      sessions++;
      return { retention_days: 7 };
    },
    send: async (_a, _b, _c, _d, progress) => {
      progress({ kind: "started", runId: "run" });
      await gate.promise;
      progress({ kind: "completed" });
    },
  });
  await app.initialize();
  const pending = app.submit("Q", "en");
  await new Promise((resolve) => setTimeout(resolve, 0));
  await app.recover();
  assert.equal(sessions, 1);
  gate.resolve();
  await pending;
});

test("start opens ready without any request, restarts after dispose and keeps later states", async () => {
  const { app, calls } = build();
  assert.equal(app.getSnapshot().lifecycle.kind, "initializing");
  app.start();
  assert.equal(app.getSnapshot().lifecycle.kind, "ready");
  app.dispose();
  app.start();
  await app.submit("Q", "en");
  assert.equal(calls.includes("create"), false);
  app.start();
  assert.equal(app.getSnapshot().lifecycle.kind, "completed");
});

test("a disposed application cannot publish through a late session response", async () => {
  const gate = Promise.withResolvers<{ retention_days: number }>();
  const { app } = build({ session: () => gate.promise });
  app.start();
  const pending = app.submit("Q", "en");
  app.dispose();
  gate.resolve({ retention_days: 7 });
  assert.equal(await pending, true);
  assert.equal(app.getSnapshot().retentionDays, null);
});

test("a returning visitor's first send joins the latest conversation without creating one", async () => {
  const sent: string[] = [];
  const { app, calls } = build({
    send: async (id, _text, _locale, _signal, progress) => {
      sent.push(id);
      progress({ kind: "started", runId: "run" });
      progress({ kind: "completed" });
    },
  });
  app.start();
  assert.equal(calls.length, 0);
  await app.submit("Q", "en");
  assert.deepEqual(sent, ["c1"]);
  assert.equal(calls.includes("create"), false);
  const state = app.getSnapshot();
  assert.equal(state.active, "c1");
  assert.deepEqual(
    state.items.map((item) => item.id),
    ["c1", "c2"],
  );
  assert.deepEqual(
    state.history.map((message) => message.role),
    ["assistant", "user"],
  );
});

test("New chat before the first send creates a new conversation instead", async () => {
  const sent: string[] = [];
  const { app, calls } = build({
    send: async (id, _text, _locale, _signal, progress) => {
      sent.push(id);
      progress({ kind: "started", runId: "run" });
      progress({ kind: "completed" });
    },
  });
  app.start();
  await app.newChat();
  await app.submit("Q", "en");
  assert.ok(calls.includes("create"));
  assert.deepEqual(sent, ["c2"]);
  assert.equal(calls.includes("messages:c1"), false);
});

test("a failed history load on the first send stops before sending and a retry sends", async () => {
  let sends = 0;
  let broken = true;
  const { app } = build({
    messages: async () => {
      if (broken) throw new AssistantError("unavailable");
      return [answer];
    },
    send: async (_id, _text, _locale, _signal, progress) => {
      sends++;
      progress({ kind: "started", runId: "run" });
      progress({ kind: "completed" });
    },
  });
  app.start();
  await app.submit("Q", "en");
  assert.equal(sends, 0);
  assert.equal(app.getSnapshot().notice, "unavailable");
  broken = false;
  await app.submit("Q", "en");
  assert.equal(sends, 1);
  assert.equal(app.getSnapshot().active, "c1");
});

test("concurrent first sends from a returning visitor resolve one session and one selection", async () => {
  const gate = Promise.withResolvers<void>();
  let sessions = 0;
  let reads = 0;
  const { app } = build({
    session: async () => {
      sessions++;
      await gate.promise;
      return { retention_days: 7 };
    },
    messages: async () => {
      reads++;
      return [];
    },
  });
  app.start();
  const one = app.submit("One", "en");
  const two = app.submit("Two", "en");
  gate.resolve();
  assert.equal(await two, false);
  await one;
  assert.equal(sessions, 1);
  assert.equal(reads, 2);
});
