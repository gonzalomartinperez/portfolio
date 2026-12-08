import assert from "node:assert/strict";
import { test } from "vitest";
import {
  parseCitation,
  parseConversation,
  parseMessage,
  parsePage,
  parseSession,
  record,
  text,
} from "../../src/features/assistant/adapters/validate.ts";

const sha = "a".repeat(40);
const url = `https://github.com/gonzalomartinperez/portfolio/blob/${sha}/src/a.ts`;
const citation = { id: "c1", label: "A", url, source_type: "code" };

test("record rejects null, arrays and primitives", () => {
  assert.equal(record({}), true);
  assert.equal(record(null), false);
  assert.equal(record([]), false);
  assert.equal(record("x"), false);
});

test("text enforces non-empty and the length ceiling", () => {
  assert.equal(text("a", 1), true);
  assert.equal(text("", 5), false);
  assert.equal(text("ab", 1), false);
  assert.equal(text(1), false);
  assert.equal(text("x".repeat(20_000)), true);
  assert.equal(text("x".repeat(20_001)), false);
});

test("citation accepts only pinned-commit portfolio URLs and known source types", () => {
  assert.deepEqual(parseCitation(citation), {
    ...citation,
    path: null,
    start_line: null,
    end_line: null,
  });
  for (const bad of [
    { ...citation, url: "https://evil.example/x" },
    { ...citation, url: `https://github.com/gonzalomartinperez/portfolio/blob/main/a.ts` },
    { ...citation, url: `http://github.com/gonzalomartinperez/portfolio/blob/${sha}/a.ts` },
    { ...citation, source_type: "other" },
    { ...citation, id: "" },
    { ...citation, label: "x".repeat(201) },
    null,
    "str",
  ]) {
    assert.equal(parseCitation(bad), null);
  }
});

test("citation keeps valid path and line numbers and nulls invalid ones", () => {
  const ok = parseCitation({ ...citation, path: "src/a.ts", start_line: 3, end_line: 9 });
  assert.equal(ok?.path, "src/a.ts");
  assert.equal(ok?.start_line, 3);
  assert.equal(ok?.end_line, 9);
  for (const n of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "3", Number.NaN]) {
    const c = parseCitation({ ...citation, path: "", start_line: n, end_line: n });
    assert.equal(c?.start_line, null);
    assert.equal(c?.end_line, null);
    assert.equal(c?.path, null);
  }
});

test("conversation requires all four bounded fields", () => {
  const ok = { id: "i", title: "t", created_at: "c", updated_at: "u", extra: 1 };
  assert.deepEqual(parseConversation(ok), {
    id: "i",
    title: "t",
    created_at: "c",
    updated_at: "u",
  });
  assert.throws(() => parseConversation({ ...ok, title: "x".repeat(81) }), /Invalid conversation/);
  assert.throws(() => parseConversation({ ...ok, id: undefined }), /Invalid conversation/);
  assert.throws(() => parseConversation(null), /Invalid conversation/);
});

test("page validates items, size cap and optional cursor", () => {
  assert.deepEqual(parsePage({ items: [1] }), { items: [1], cursor: null });
  assert.deepEqual(parsePage({ items: [], next_cursor: null }), { items: [], cursor: null });
  assert.deepEqual(parsePage({ items: [], next_cursor: "n" }), { items: [], cursor: "n" });
  assert.throws(() => parsePage({ items: "no" }), /Invalid page/);
  assert.throws(() => parsePage({ items: new Array(1001).fill(0) }), /Invalid page/);
  assert.throws(() => parsePage({ items: [], next_cursor: "" }), /Invalid page/);
  assert.throws(() => parsePage({ items: [], next_cursor: 5 }), /Invalid page/);
  assert.equal(parsePage({ items: new Array(1000).fill(0) }).items.length, 1000);
});

test("message validates role and drops malformed citations instead of failing", () => {
  const base = { id: "m", role: "assistant", content: "hi", created_at: "t", citations: [] };
  assert.deepEqual(parseMessage(base).citations, []);
  const mixed = parseMessage({ ...base, citations: [citation, { id: "bad" }] });
  assert.equal(mixed.citations.length, 1);
  assert.equal(parseMessage({ ...base, role: "user", content: "" }).content, "");
  assert.throws(() => parseMessage({ ...base, role: "system" }), /Invalid message/);
  assert.throws(() => parseMessage({ ...base, content: 1 }), /Invalid message/);
  assert.throws(() => parseMessage({ ...base, content: "x".repeat(40_001) }), /Invalid message/);
  assert.throws(() => parseMessage({ ...base, citations: "no" }), /Invalid message/);
  assert.throws(
    () => parseMessage({ ...base, citations: new Array(101).fill(citation) }),
    /Invalid message/,
  );
  assert.throws(() => parseMessage({ ...base, created_at: "" }), /Invalid message/);
});

test("session needs a bounded csrf token and a positive integer retention", () => {
  assert.deepEqual(parseSession({ csrf_token: "t", retention_days: 30, x: 1 }), {
    retention_days: 30,
    csrf_token: "t",
  });
  for (const bad of [
    { csrf_token: "t", retention_days: 0 },
    { csrf_token: "t", retention_days: 1.5 },
    { csrf_token: "t", retention_days: "3" },
    { csrf_token: "", retention_days: 3 },
    { csrf_token: "x".repeat(129), retention_days: 3 },
    null,
  ]) {
    assert.throws(() => parseSession(bad), /Invalid session/);
  }
});
