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

import { easeProgress, journeyProgress } from "../../src/features/hero/domain/scroll-progress.ts";
import {
  frameDelta,
  rebaseElapsed,
  seekElapsed,
} from "../../src/features/tool-carousel/domain/rail-motion.ts";

describe("frame clock", () => {
  test("the first frame after a resume advances nothing and slow frames are capped", () => {
    expect(frameDelta(1000, 0)).toBe(0);
    expect(frameDelta(1016, 1000)).toBeCloseTo(0.016, 5);
    expect(frameDelta(5000, 1000)).toBe(0.1);
    expect(frameDelta(900, 1000)).toBe(0);
  });

  test("a resize keeps the loop position and a seek is clamped to three loops", () => {
    expect(rebaseElapsed(25, 100, 40)).toBe(10);
    expect(rebaseElapsed(125, 100, 40)).toBe(10);
    expect(rebaseElapsed(10, 0, 40)).toBe(0);
    expect(seekElapsed(0.5, 20)).toBe(10);
    expect(seekElapsed(9, 20)).toBe(60);
    expect(seekElapsed(-1, 20)).toBe(0);
  });
});

describe("journey progress and easing", () => {
  test("progress ends at 1 at the end of the pinned span minus the reading hold", () => {
    expect(journeyProgress(0, 0, 2580, 770, 270)).toBe(0);
    expect(journeyProgress(770, 0, 2580, 770, 270)).toBe(0.5);
    expect(journeyProgress(1810, 0, 2580, 770, 270)).toBe(1);
    expect(journeyProgress(1881, 71, 2580, 770, 270)).toBe(1);
  });

  test("a journey no taller than the viewport is a step at its top", () => {
    expect(journeyProgress(50, 100, 700, 770, 0)).toBe(0);
    expect(journeyProgress(100, 100, 700, 770, 0)).toBe(0);
    expect(journeyProgress(101, 100, 700, 770, 0)).toBe(1);
    expect(journeyProgress(-20, 100, 0, 0, 0)).toBe(0);
  });

  test("easing converges to the target and settles exactly, frame by frame", () => {
    let value = 0;
    let frames = 0;
    while (value !== 1 && frames < 100) {
      value = easeProgress(value, 1, 1 / 60);
      frames += 1;
      expect(value).toBeGreaterThan(0);
    }
    expect(value).toBe(1);
    expect(frames).toBeLessThan(60);
  });

  test("slow frames still settle within a handful of frames (starved machine)", () => {
    let value = 0;
    let frames = 0;
    while (value !== 1 && frames < 20) {
      value = easeProgress(value, 1, 1);
      frames += 1;
    }
    expect(value).toBe(1);
    expect(frames).toBeLessThanOrEqual(4);
  });

  test("easing runs backwards, ignores negative time and holds when already at target", () => {
    expect(easeProgress(1, 0, 0.1)).toBeLessThan(1);
    expect(easeProgress(0.4, 1, -5)).toBe(0.4);
    expect(easeProgress(0.4, 0.4, 0.1)).toBe(0.4);
    expect(easeProgress(0.99995, 1, 0)).toBe(1);
  });
});
