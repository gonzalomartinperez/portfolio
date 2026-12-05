import { describe, expect, test } from "vitest";
import { rovingTarget } from "../../src/features/architecture-diagrams/domain/roving-focus.ts";

describe("rovingTarget", () => {
  test.each([
    ["ArrowRight", 1, 4, 2],
    ["ArrowDown", 1, 4, 2],
    ["ArrowLeft", 2, 4, 1],
    ["ArrowUp", 2, 4, 1],
    ["Home", 3, 4, 0],
    ["End", 0, 4, 3],
  ])("%s from %i of %i moves to %i", (key, current, count, expected) => {
    expect(rovingTarget(key, current, count)).toBe(expected);
  });

  test("an arrow past an end clamps to that end so the default stays suppressed", () => {
    expect(rovingTarget("ArrowLeft", 0, 4)).toBe(0);
    expect(rovingTarget("ArrowUp", 0, 4)).toBe(0);
    expect(rovingTarget("ArrowRight", 3, 4)).toBe(3);
    expect(rovingTarget("ArrowDown", 3, 4)).toBe(3);
  });

  test("Home on the first node and End on the last do nothing", () => {
    expect(rovingTarget("Home", 0, 4)).toBeNull();
    expect(rovingTarget("End", 3, 4)).toBeNull();
  });

  test("ignores other keys, an unknown current node and an empty diagram", () => {
    expect(rovingTarget("a", 1, 4)).toBeNull();
    expect(rovingTarget("Enter", 1, 4)).toBeNull();
    expect(rovingTarget("ArrowRight", -1, 4)).toBeNull();
    expect(rovingTarget("Home", -1, 4)).toBeNull();
    expect(rovingTarget("ArrowRight", 0, 0)).toBeNull();
  });
});
