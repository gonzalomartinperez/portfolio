import { describe, expect, it } from "vitest";
import { contrastRatio, luminance, over, worstContrast } from "../helpers/contrast";

describe("contrast helper", () => {
  it("matches the WCAG reference ratios", () => {
    expect(luminance([255, 255, 255])).toBeCloseTo(1, 6);
    expect(luminance([0, 0, 0])).toBe(0);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 6);
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBe(1);
  });

  it("composites translucent text over its backdrop", () => {
    expect(over([0, 0, 0, 0.5], [200, 100, 50])).toEqual([100, 50, 25]);
    expect(over([10, 20, 30, 1], [200, 100, 50])).toEqual([10, 20, 30]);
  });

  it("takes the worst of the sampled backdrops for dark and light text", () => {
    const dark = worstContrast(
      [15, 20, 27, 1],
      [
        [250, 250, 251],
        [120, 130, 150],
      ],
    );
    expect(dark).toBeCloseTo(contrastRatio([15, 20, 27], [120, 130, 150]), 6);
    const light = worstContrast(
      [255, 255, 255, 1],
      [
        [10, 110, 155],
        [200, 210, 220],
      ],
    );
    expect(light).toBeCloseTo(contrastRatio([255, 255, 255], [200, 210, 220]), 6);
  });
});
