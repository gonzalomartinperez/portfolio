import { describe, expect, test } from "vitest";
import { scrollProgress } from "../../src/features/hero/domain/scroll-progress.ts";
import {
  loopFraction,
  tileOffset,
  wrap,
} from "../../src/features/tool-carousel/domain/rail-motion.ts";

describe("rail motion", () => {
  test("wrap keeps values inside [start, start + span)", () => {
    expect(wrap(-100, 300, 50)).toBe(50);
    expect(wrap(-100, 300, 200)).toBe(-100);
    expect(wrap(-100, 300, 250)).toBe(-50);
    expect(wrap(-100, 300, -250)).toBe(50);
    expect(wrap(5, 0, 99)).toBe(5);
  });

  test("loopFraction repeats every duration and ignores bad input", () => {
    expect(loopFraction(0, 10)).toBe(0);
    expect(loopFraction(2.5, 10)).toBe(0.25);
    expect(loopFraction(12.5, 10)).toBe(0.25);
    expect(loopFraction(-2.5, 10)).toBe(0.75);
    expect(loopFraction(5, 0)).toBe(0);
    expect(loopFraction(Number.NaN, 10)).toBe(0);
  });

  test("a tile starts at rest and travels in the row direction", () => {
    const item = { left: 100, width: 80 };
    expect(tileOffset(item, 16, 1000, -1, 0)).toBe(0);
    expect(tileOffset(item, 16, 1000, -1, 0.05)).toBe(-50);
    expect(tileOffset(item, 16, 1000, 1, 0.05)).toBe(50);
  });

  test("a tile leaving the left edge re-enters at the right end of the rail", () => {
    const item = { left: 100, width: 80 };
    // Fully off the left edge is x = -(left + width + gap); one pixel further wraps to the far side.
    expect(tileOffset(item, 16, 1000, -1, 0.196)).toBe(-196);
    expect(tileOffset(item, 16, 1000, -1, 0.197)).toBeCloseTo(803, 5);
  });
});

describe("scroll progress", () => {
  test("clamps to 0 before the start and 1 after the end", () => {
    expect(scrollProgress(0, 100, 400)).toBe(0);
    expect(scrollProgress(100, 100, 400)).toBe(0);
    expect(scrollProgress(300, 100, 400)).toBe(0.5);
    expect(scrollProgress(900, 100, 400)).toBe(1);
  });

  test("a zero-length span is a step", () => {
    expect(scrollProgress(99, 100, 0)).toBe(0);
    expect(scrollProgress(100, 100, 0)).toBe(1);
  });
});
