/**
 * Light-theme ("ink on paper") rules of the solar scene that must stay testable without WebGL.
 *
 * How far the decorative scene recedes behind reading text. The engine applies two factors that
 * multiply under a paragraph: the host opacity (the veil, which eases with scroll) and, inside
 * every text block, the reading mask of each material (`readingFactor()` in the shaders).
 */

/** Gray body text on a light page has the least headroom, so the scene recedes further there. */
export const inkReadingBoost = 0.75;

/** Host opacity at the top of a page and once the reader is a few viewports down. */
export function veilBounds(light: boolean) {
  return { top: light ? 0.9 : 0.82, floor: light ? 0.5 : 0.48 };
}

/** Host opacity for a scroll depth measured in viewports; smooth between the two bounds. */
export function readingVeil(light: boolean, viewports: number): number {
  const { top, floor } = veilBounds(light);
  const reading = Math.min(1, Math.max(0, (viewports - 0.08) / 0.75));
  return top - reading * reading * (3 - 2 * reading) * (top - floor);
}

/**
 * Share of a material that remains visible inside a text block, where the feathered mask is 1:
 * the shader computes `1 - mask * (1 - (1 - strength) * (1 - boost))`.
 */
export function readingResidual(strength: number, boost: number): number {
  return (1 - strength) * (1 - boost);
}

/** Night-side opacity of planets and clouds: clear in the dark theme, an ink wash on paper. */
export const nightAlphaFor = (ink: boolean) => (ink ? 0.62 : 1);
export const cloudNightAlphaFor = (ink: boolean) => (ink ? 0.1 : 1);

/** A faint bluish earthshine keeps night sides reading as spheres, not holes, on black. */
export const darkAmbient = [0.022, 0.026, 0.038] as const;
/** On paper the night side is a navy ink wash: opaque enough to read as a shaded sphere. */
export const inkAmbient = [0.05, 0.075, 0.13] as const;
