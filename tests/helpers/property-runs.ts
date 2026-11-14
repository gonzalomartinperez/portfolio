export const numRuns = Number(process.env.FAST_CHECK_RUNS ?? 100);

if (!Number.isInteger(numRuns) || numRuns < 1 || numRuns > 100_000) {
  throw new RangeError("FAST_CHECK_RUNS must be an integer between 1 and 100000");
}

/**
 * Optional fixed seed. Leave FAST_CHECK_SEED unset for a fresh random run; fast-check logs the
 * seed and counterexample path of every failure, so replay one by exporting that seed.
 */
export const seed =
  process.env.FAST_CHECK_SEED === undefined ? undefined : Number(process.env.FAST_CHECK_SEED);

if (seed !== undefined && !Number.isSafeInteger(seed)) {
  throw new RangeError("FAST_CHECK_SEED must be an integer");
}
