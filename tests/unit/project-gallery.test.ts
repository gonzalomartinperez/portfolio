import { describe, expect, it } from "vitest";
import { stepWithinVisible } from "../../src/features/project-gallery/domain/lightbox-navigation.ts";

describe("lightbox navigation within the active filter (PF-M3-5)", () => {
  const filtered = [2, 5, 9];

  it("moves forward and backward only across filtered slides", () => {
    expect(stepWithinVisible(filtered, 2, 1)).toBe(5);
    expect(stepWithinVisible(filtered, 5, 1)).toBe(9);
    expect(stepWithinVisible(filtered, 5, -1)).toBe(2);
  });

  it("wraps at both ends of the filtered list", () => {
    expect(stepWithinVisible(filtered, 9, 1)).toBe(2);
    expect(stepWithinVisible(filtered, 2, -1)).toBe(9);
  });

  it("returns to the first filtered slide when the current one is filtered out", () => {
    expect(stepWithinVisible(filtered, 3, 1)).toBe(2);
  });

  it("lands on the first filtered slide whatever the direction when the current one is hidden", () => {
    expect(stepWithinVisible(filtered, 3, -1)).toBe(2);
    expect(stepWithinVisible(filtered, 3, 2)).toBe(2);
  });

  it("stays closed when nothing is open or nothing is visible", () => {
    expect(stepWithinVisible(filtered, null, 1)).toBeNull();
    expect(stepWithinVisible([], 4, 1)).toBeNull();
  });
});
