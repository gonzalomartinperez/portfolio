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
