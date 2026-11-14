export const numRuns = Number(process.env.FAST_CHECK_RUNS ?? 100);

if (!Number.isInteger(numRuns) || numRuns < 1 || numRuns > 100_000) {
  throw new RangeError("FAST_CHECK_RUNS must be an integer between 1 and 100000");
}
