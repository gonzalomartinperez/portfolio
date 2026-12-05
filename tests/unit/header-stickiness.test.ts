import { describe, expect, test } from "vitest";
import { MAX_STICKY_SHARE, shouldStick } from "../../src/shell/header-stickiness";

describe("shouldStick", () => {
  test("pins a header that covers up to the allowed share of the viewport", () => {
    expect(shouldStick(100, 844)).toBe(true);
    expect(shouldStick(844 * MAX_STICKY_SHARE, 844)).toBe(true);
  });

  test("stops pinning a header taller than the allowed share", () => {
    expect(shouldStick(591, 844)).toBe(false);
    expect(shouldStick(844 * MAX_STICKY_SHARE + 1, 844)).toBe(false);
  });

  test("keeps pinning when the viewport size is unknown", () => {
    expect(shouldStick(300, 0)).toBe(true);
    expect(shouldStick(300, -1)).toBe(true);
  });
});
