/** Scroll progress through a section, 0 at `start` and 1 at `start + length`. */
export function scrollProgress(scrollY: number, start: number, length: number): number {
  if (length <= 0) return scrollY >= start ? 1 : 0;
  return Math.min(1, Math.max(0, (scrollY - start) / length));
}
