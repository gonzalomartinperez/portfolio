/** WCAG 2 contrast math over 8-bit sRGB, shared by browser specs that sample rendered pixels. */
export type Rgb = readonly [number, number, number];
export type Rgba = readonly [number, number, number, number];

const channel = (value: number) => {
  const unit = value / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};

export function luminance([red, green, blue]: Rgb): number {
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Composites a possibly translucent text color over the backdrop it is painted on. */
export function over([red, green, blue, alpha]: Rgba, backdrop: Rgb): Rgb {
  return [
    red * alpha + backdrop[0] * (1 - alpha),
    green * alpha + backdrop[1] * (1 - alpha),
    blue * alpha + backdrop[2] * (1 - alpha),
  ];
}

/**
 * Worst contrast of a text color against the darkest and lightest backdrop pixels found behind
 * it; either extreme can be the worst, depending on whether the text is lighter or darker.
 */
export function worstContrast(text: Rgba, backdrops: readonly Rgb[]): number {
  return Math.min(...backdrops.map((backdrop) => contrastRatio(over(text, backdrop), backdrop)));
}
