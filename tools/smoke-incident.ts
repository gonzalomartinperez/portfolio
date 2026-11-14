export type Decision = "open" | "comment" | "close" | "none";

/**
 * Decide what the single tracking issue needs, given the conclusions of recent completed runs
 * (newest first, the current run included) and whether the issue is already open.
 *
 * One issue per incident: open (or reopen a closed one) exactly at the third consecutive failure, add one
 * status comment when the incident reaches twice the threshold (about three hours), and close when the
 * newest run succeeds. The threshold is the owner email budget from OD-75.
 */
export function decideIncident(
  conclusions: readonly string[],
  issueOpen: boolean,
  threshold = 3,
): Decision {
  const [latest] = conclusions;
  if (latest === "success") return issueOpen ? "close" : "none";
  if (latest !== "failure") return "none";
  let streak = 0;
  for (const conclusion of conclusions) {
    if (conclusion !== "failure") break;
    streak += 1;
  }
  if (streak < threshold) return "none";
  // Only the run that first reaches the threshold opens: an issue closed by hand during an
  // ongoing streak is never reopened by later failures.
  if (!issueOpen) return streak === threshold ? "open" : "none";
  return streak === threshold * 2 ? "comment" : "none";
}

if (import.meta.main) {
  const [state, ...conclusions] = process.argv.slice(2);
  if (state !== "open" && state !== "closed")
    throw new Error("usage: <open|closed> <conclusion>...");
  console.log(decideIncident(conclusions, state === "open"));
}
