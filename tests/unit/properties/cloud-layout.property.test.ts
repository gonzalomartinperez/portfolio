import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import { cloudEntrance, layoutCloud } from "../../../src/features/hero/domain/cloud-layout.ts";
import { numRuns, seed } from "../../helpers/property-runs.ts";

const epsilon = 1e-6;
const bounds = fc.record({
  width: fc.integer({ min: 240, max: 2400 }),
  height: fc.integer({ min: 240, max: 1400 }),
  top: fc.integer({ min: 0, max: 50 }),
  bottom: fc.integer({ min: 0, max: 50 }),
  markWidth: fc.integer({ min: 8, max: 160 }),
  markHeight: fc.integer({ min: 8, max: 100 }),
  copyWidth: fc.integer({ min: 0, max: 200 }),
  copyHeight: fc.integer({ min: 0, max: 100 }),
  count: fc.integer({ min: 0, max: 12 }),
});

test("property: cloud layouts are finite bounded and deterministic", () => {
  fc.assert(
    fc.property(bounds, (input) => {
      const before = JSON.stringify(input);
      const result = layoutCloud(input);
      assert.deepEqual(result, layoutCloud(input));
      assert.equal(JSON.stringify(input), before);
      assert.equal(result.positions.length, input.count);
      assert.ok(Number.isFinite(result.scale) && result.scale >= 0 && result.scale <= 1);
      assert.ok(Number.isFinite(result.center.x) && Number.isFinite(result.center.y));
      for (const { x, y } of result.positions) assert.ok(Number.isFinite(x) && Number.isFinite(y));
      // Scale 0 means no room: the marks collapse to the origin and are not drawn, so the
      // bounds below only apply to a visible layout (counterexample: 240x240 with a 41px bottom).
      if (result.scale === 0) return;
      for (const { x, y } of result.positions) {
        assert.ok(Math.abs(x) + (input.markWidth * result.scale) / 2 <= input.width / 2);
        assert.ok(y >= -input.height / 2 + input.top);
        assert.ok(y <= input.height / 2 - input.bottom - cloudEntrance.offset);
      }
      const markWidth = input.markWidth * result.scale;
      const markHeight = input.markHeight * result.scale;
      const { positions } = result;
      for (const [index, a] of positions.entries()) {
        // Clear of the copy box (12px gap) once fully revealed.
        assert.ok(
          Math.abs(a.x) >= (input.copyWidth + markWidth) / 2 + 12 - epsilon ||
            Math.abs(a.y - result.center.y) >= (input.copyHeight + markHeight) / 2 + 12 - epsilon,
          "mark overlaps the copy box",
        );
        // Marks keep a 6px gap on at least one axis.
        for (const b of positions.slice(index + 1)) {
          assert.ok(
            Math.abs(a.x - b.x) >= markWidth + 6 - epsilon ||
              Math.abs(a.y - b.y) >= markHeight + 6 - epsilon,
            "marks overlap",
          );
        }
      }
    }),
    {
      numRuns,
      seed,
      examples: [
        [
          {
            width: 240,
            height: 240,
            top: 0,
            bottom: 41,
            markWidth: 26,
            markHeight: 15,
            copyWidth: 183,
            copyHeight: 68,
            count: 6,
          },
        ],
      ],
    },
  );
});
