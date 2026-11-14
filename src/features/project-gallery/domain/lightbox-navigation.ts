/**
 * Moves the lightbox within the slides the active filter shows. `visible` holds the indices of
 * the full slide list in display order; the result is an index into the full list, so labels and
 * images stay addressable by their original position.
 */
export function stepWithinVisible(
  visible: readonly number[],
  current: number | null,
  delta: number,
): number | null {
  if (current === null || visible.length === 0) return null;
  const position = visible.indexOf(current);
  if (position === -1) return visible[0] ?? null;
  const next = (((position + delta) % visible.length) + visible.length) % visible.length;
  return visible[next] ?? null;
}
