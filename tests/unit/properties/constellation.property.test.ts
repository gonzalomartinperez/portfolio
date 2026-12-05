import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import {
  buildConstellation,
  projectConstellation,
} from "../../../src/features/hero/domain/constellation.ts";
import { numRuns, seed } from "../../helpers/property-runs.ts";

test("property: constellation outputs are finite, bounded and seed-stable", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 256 }), fc.integer(), (count, seed) => {
      const constellation = buildConstellation(count, seed);
      assert.equal(constellation.count, count);
      assert.equal(constellation.positions.length, count * 3);
      assert.equal(constellation.seeds.length, count);
      assert.deepEqual(constellation, buildConstellation(count, seed));
      for (const coordinate of constellation.positions) {
        assert.ok(Number.isFinite(coordinate), `non-finite coordinate for count=${count}`);
        assert.ok(Math.abs(coordinate) <= 1);
      }
      for (const value of constellation.seeds) {
        assert.ok(Number.isFinite(value));
        assert.ok(value >= 0 && value <= 1);
      }
    }),
    { numRuns, seed, examples: [[1, 0]] },
  );
});

test("property: constellation projection is finite bounded depth-ordered and seed-stable", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 256 }),
      fc.integer(),
      fc.double({ min: -100, max: 100, noNaN: true }),
      (count, seed, rotation) => {
        const constellation = buildConstellation(count, seed);
        const points = projectConstellation(constellation, rotation);
        assert.equal(points.length, count);
        assert.deepEqual(points, projectConstellation(buildConstellation(count, seed), rotation));
        assert.deepEqual(
          points.map((point) => point.seed).sort(),
          Array.from(constellation.seeds).sort(),
        );
        let previousDepth = 0;
        for (const point of points) {
          for (const value of Object.values(point)) assert.ok(Number.isFinite(value));
          assert.ok(Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1);
          assert.ok(point.depth >= previousDepth && point.depth <= 1);
          previousDepth = point.depth;
        }
      },
    ),
    { numRuns, seed, examples: [[1, 0, 0]] },
  );
});
