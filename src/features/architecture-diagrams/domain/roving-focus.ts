const STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Index of the diagram node that should take focus for a key press, or null when the key does
 * nothing (unknown key, unknown current node, Home on the first node, End on the last). An arrow
 * past either end clamps to that end, so the browser default is still suppressed there.
 */
export function rovingTarget(key: string, current: number, count: number): number | null {
  if (current < 0 || count <= 0) return null;
  let target: number;
  if (key === "Home") target = 0;
  else if (key === "End") target = count - 1;
  else if (key in STEP) target = current + (STEP[key] as number);
  else return null;
  if (target === current) return null;
  return Math.max(0, Math.min(count - 1, target));
}
