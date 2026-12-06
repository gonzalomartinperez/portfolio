/** Scroll progress through a section, 0 at `start` and 1 at `start + length`. */
export function scrollProgress(scrollY: number, start: number, length: number): number {
  if (length <= 0) return scrollY >= start ? 1 : 0;
  return Math.min(1, Math.max(0, (scrollY - start) / length));
}

/** Progress through a sticky journey: it starts when the journey top meets the viewport top. */
export function journeyProgress(
  scrollY: number,
  journeyTop: number,
  journeyHeight: number,
  viewportHeight: number,
  readingHold: number,
): number {
  const length = Math.max(1, journeyHeight - viewportHeight - readingHold);
  return scrollProgress(scrollY, journeyTop, length);
}

const maxEaseStep = 0.25;
const easeRate = 12;
const settleEpsilon = 0.0002;

/**
 * One frame of exponential easing toward the scroll target. The step is capped at 250 ms (not the
 * 50 ms render cap) so a slow frame still advances by wall-clock time, and the last 0.02 % snaps so
 * the scene always settles instead of approaching the target forever.
 */
export function easeProgress(visual: number, target: number, seconds: number): number {
  const step = Math.min(Math.max(seconds, 0), maxEaseStep);
  const next = visual + (target - visual) * (1 - Math.exp(-step * easeRate));
  return Math.abs(target - next) < settleEpsilon ? target : next;
}
