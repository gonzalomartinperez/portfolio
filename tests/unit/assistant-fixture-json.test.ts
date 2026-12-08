import assert from "node:assert/strict";
import { test } from "vitest";
import {
  errorMessage,
  field,
  integer,
  isRecord,
  list,
  record,
  text,
} from "../../tools/assistant-fixture-json.ts";

test("isRecord and record reject arrays, null and primitives", () => {
  assert.equal(isRecord({}), true);
  assert.equal(isRecord([]), false);
  assert.equal(isRecord(null), false);
  assert.throws(() => record([]), /Expected an object/);
  assert.deepEqual(record({ a: 1 }), { a: 1 });
});

test("list, text and integer enforce their exact type", () => {
  assert.deepEqual(list([1]), [1]);
  assert.throws(() => list({}), /Expected an array/);
  assert.equal(text(""), "");
  assert.throws(() => text(1), /Expected a string/);
  assert.equal(integer(-3), -3);
  for (const bad of [1.5, "1", Number.NaN, Number.MAX_SAFE_INTEGER + 1, null])
    assert.throws(() => integer(bad), /Expected an integer/);
});

test("field walks nested records and yields undefined off the path", () => {
  const value = { a: { b: { c: 7 } }, list: [1] };
  assert.equal(field(value, "a", "b", "c"), 7);
  assert.equal(field(value, "a", "x", "c"), undefined);
  assert.equal(field(value, "list", "0"), undefined);
  assert.equal(field(value), value);
  assert.equal(field(null, "a"), undefined);
});

test("errorMessage reads Error messages and hides anything else", () => {
  assert.equal(errorMessage(new Error("boom")), "boom");
  assert.equal(errorMessage("boom"), "Unknown error");
});
