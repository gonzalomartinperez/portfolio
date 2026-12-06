import { describe, expect, it } from "vitest";
import {
  cloudNightAlphaFor,
  darkAmbient,
  inkAmbient,
  inkReadingBoost,
  nightAlphaFor,
  readingResidual,
  readingVeil,
  veilBounds,
} from "../../src/features/solar-system/domain/ink-theme";
import { contrastRatio, type Rgb } from "../helpers/contrast";

/**
 * Worst-frame contrast of text over the light scene (PF-M3-10), from the compositing rules
 * instead of GPU pixels: inside a text block a material keeps `readingResidual` of its strength
 * and the host opacity (`readingVeil`) scales the whole scene, so the darkest thing the scene can
 * put behind a line of copy is bounded. The paper and text colors are the light theme tokens.
 */
const paper: Rgb = [250, 250, 251];
const textColors: Record<string, Rgb> = {
  "text-primary": [15, 20, 27],
  "text-secondary": [72, 84, 106],
  "text-muted": [92, 104, 123],
};
/** Reading strengths of the materials that cover area (not sub-pixel specks): see the engine. */
const areaStrengths = { body: 0.72, atmosphere: 0.78, ring: 0.72 };
/** Absolute bound: an opaque black body. The real darkest night side is lighter than this. */
const black: Rgb = [0, 0, 0];

const backdropBehindText = (strength: number, veil: number): Rgb => {
  const share = readingResidual(strength, inkReadingBoost) * veil;
  return paper.map(
    (value, channel) => value * (1 - share) + black[channel] * share,
  ) as unknown as Rgb;
};

describe("light scene behind reading text", () => {
  const topVeil = readingVeil(true, 0);

  it("keeps every text color at AA over the darkest possible body, at the top of the page", () => {
    for (const [name, strength] of Object.entries(areaStrengths).filter(
      ([key]) => key !== "orbitLine",
    )) {
      const backdrop = backdropBehindText(strength, topVeil);
      for (const [label, color] of Object.entries(textColors)) {
        expect(contrastRatio(color, backdrop), `${label} over ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("rejects a boost weak enough to break the guarantee", () => {
    const weak = (1 - 0.72) * (1 - 0.3) * topVeil;
    const backdrop = paper.map((value) => value * (1 - weak)) as unknown as Rgb;
    expect(contrastRatio(textColors["text-muted"], backdrop)).toBeLessThan(4.5);
  });

  it("recedes as the reader scrolls and never exceeds the bounds", () => {
    const { top, floor } = veilBounds(true);
    expect(readingVeil(true, 0)).toBe(top);
    expect(readingVeil(true, 10)).toBeCloseTo(floor, 6);
    expect(readingVeil(true, 0.4)).toBeLessThan(top);
    expect(readingVeil(true, 0.4)).toBeGreaterThan(floor);
    expect(readingVeil(false, 0)).toBeLessThan(top);
  });

  it("shades night sides as ink on paper only", () => {
    expect(nightAlphaFor(false)).toBe(1);
    expect(nightAlphaFor(true)).toBeGreaterThan(0.5);
    expect(nightAlphaFor(true)).toBeLessThan(1);
    expect(cloudNightAlphaFor(false)).toBe(1);
    expect(cloudNightAlphaFor(true)).toBeLessThan(0.2);
  });

  it("lights the ink night side more than the dark one, in the blue family", () => {
    darkAmbient.forEach((value, channel) => {
      expect(inkAmbient[channel]).toBeGreaterThan(value);
    });
    expect(inkAmbient[2]).toBeGreaterThan(inkAmbient[0]);
  });
});
