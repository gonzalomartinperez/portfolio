/** Wraps `value` into the half-open range [start, start + span). */
export function wrap(start: number, span: number, value: number): number {
  if (span <= 0) return start;
  return start + ((((value - start) % span) + span) % span);
}

/** Fraction (0 <= f < 1) of the current loop after `elapsed` seconds of a `duration` second loop. */
export function loopFraction(elapsed: number, duration: number): number {
  if (duration <= 0 || !Number.isFinite(elapsed)) return 0;
  const fraction = (elapsed / duration) % 1;
  return fraction < 0 ? fraction + 1 : fraction;
}

export interface RailItem {
  left: number;
  width: number;
}

/**
 * Horizontal offset of one tile. The whole rail travels `direction * span` per loop and each tile
 * wraps around the rail so the row never shows a gap.
 */
export function tileOffset(
  item: RailItem,
  gap: number,
  span: number,
  direction: -1 | 1,
  fraction: number,
): number {
  const start = -item.left - item.width - gap;
  return wrap(start, span, direction * span * fraction);
}

/** Seconds since the previous frame, 0 on the first frame after a start or resume, capped at 100 ms. */
export function frameDelta(now: number, last: number): number {
  return last > 0 ? Math.min(Math.max((now - last) / 1000, 0), 0.1) : 0;
}

/** Elapsed seconds that keep the same loop fraction after the loop duration changes. */
export function rebaseElapsed(elapsed: number, oldDuration: number, newDuration: number): number {
  return loopFraction(elapsed, oldDuration) * newDuration;
}

/** Elapsed seconds for a debug seek of `cycles` loops, clamped to 0..3 loops. */
export function seekElapsed(cycles: number, duration: number): number {
  return duration * Math.max(0, Math.min(3, cycles));
}
