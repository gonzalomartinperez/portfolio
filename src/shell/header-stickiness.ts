/** A sticky header may cover at most this share of the viewport; beyond it, it scrolls away. */
export const MAX_STICKY_SHARE = 0.4;

/**
 * Whether the header should stay pinned. At large text sizes or on short screens a pinned header
 * can hide most of the page and the element that has focus (WCAG 2.4.11), so it stops sticking.
 */
export function shouldStick(headerHeight: number, viewportHeight: number): boolean {
  if (viewportHeight <= 0) return true;
  return headerHeight <= viewportHeight * MAX_STICKY_SHARE;
}
