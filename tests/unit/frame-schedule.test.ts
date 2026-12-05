import { describe, expect, test, vi } from "vitest";
import {
  createIdleClock,
  idleStopMs,
  loopStopped,
  readingFrameMs,
  sampleStride,
  skipFrame,
} from "../../src/features/solar-system/domain/frame-schedule.ts";

describe("frame pacing", () => {
  test("reading mode runs at 30 fps and stops after ten idle seconds", () => {
    expect(readingFrameMs).toBeCloseTo(33.33, 1);
    expect(idleStopMs).toBe(10_000);
  });

  test("a capped loop skips the display frame that arrives too soon", () => {
    const refresh = 1000 / 60;
    expect(skipFrame(116.7, 100, true, refresh)).toBe(true);
    expect(skipFrame(133.4, 100, true, refresh)).toBe(false);
  });

  test("never skips the first frame, an uncapped loop, or a frame after a long gap", () => {
    expect(skipFrame(5, 0, true, 16.7)).toBe(false);
    expect(skipFrame(105, 100, false, 16.7)).toBe(false);
    expect(skipFrame(500, 100, true, 16.7)).toBe(false);
  });

  test("samples one in two frames at 60 Hz and every frame at 30 Hz or when uncapped", () => {
    expect(sampleStride(true, 1000 / 60)).toBe(2);
    expect(sampleStride(true, 1000 / 30)).toBe(1);
    expect(sampleStride(true, 1000 / 144)).toBe(5);
    expect(sampleStride(false, 1000 / 60)).toBe(1);
  });

  test("the loop stops when paused, idle or driven on demand, and runs otherwise", () => {
    const run = { paused: false, idle: false, onDemand: false };
    expect(loopStopped(run)).toBe(false);
    expect(loopStopped({ ...run, paused: true })).toBe(true);
    expect(loopStopped({ ...run, idle: true })).toBe(true);
    expect(loopStopped({ ...run, onDemand: true })).toBe(true);
  });
});

const timers = {
  set: (callback: () => void, ms: number) => setTimeout(callback, ms),
  clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

describe("idle clock", () => {
  test("goes idle after the delay and reports it once", () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    const clock = createIdleClock(onIdle, timers, 1000);
    clock.arm(true);
    vi.advanceTimersByTime(999);
    expect(clock.idle).toBe(false);
    vi.advanceTimersByTime(1);
    expect(clock.idle).toBe(true);
    expect(onIdle).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  test("re-arming restarts the countdown", () => {
    vi.useFakeTimers();
    const clock = createIdleClock(() => {}, timers, 1000);
    clock.arm(true);
    vi.advanceTimersByTime(800);
    clock.arm(true);
    vi.advanceTimersByTime(800);
    expect(clock.idle).toBe(false);
    vi.advanceTimersByTime(200);
    expect(clock.idle).toBe(true);
    vi.useRealTimers();
  });

  test("arming while disabled cancels the countdown", () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    const clock = createIdleClock(onIdle, timers, 1000);
    clock.arm(true);
    clock.arm(false);
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
    expect(clock.idle).toBe(false);
    vi.useRealTimers();
  });

  test("reset reports whether it was idle and clears the state and the timer", () => {
    vi.useFakeTimers();
    const clock = createIdleClock(() => {}, timers, 1000);
    expect(clock.reset()).toBe(false);
    clock.arm(true);
    vi.advanceTimersByTime(1000);
    expect(clock.reset()).toBe(true);
    expect(clock.idle).toBe(false);
    clock.arm(true);
    clock.reset();
    vi.advanceTimersByTime(5000);
    expect(clock.idle).toBe(false);
    vi.useRealTimers();
  });

  test("dispose cancels a pending countdown", () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    const clock = createIdleClock(onIdle, timers, 1000);
    clock.arm(true);
    clock.dispose();
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  test("uses the ten-second default delay", () => {
    vi.useFakeTimers();
    const clock = createIdleClock(() => {}, timers);
    clock.arm(true);
    vi.advanceTimersByTime(idleStopMs - 1);
    expect(clock.idle).toBe(false);
    vi.advanceTimersByTime(1);
    expect(clock.idle).toBe(true);
    vi.useRealTimers();
  });
});
