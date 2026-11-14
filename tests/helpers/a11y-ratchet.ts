import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface A11yRatchet {
  version: 1;
  source: string;
  /** Contexts never measured yet: moderate findings there annotate instead of failing. */
  unmeasured: string[];
  /** Plan target for tab stops to the primary action; the recorded baselines are higher. */
  tabStopTarget: number;
  /** Highest tolerated moderate or minor node count per `route::rule`, across locale, theme and width. */
  moderate: Record<string, number>;
  /** Highest tolerated tab stops before the primary action, per `locale:route`. */
  tabStopsToPrimaryCta: Record<string, number>;
}

const file = fileURLToPath(new URL("../../ratchets/a11y.json", import.meta.url));

/**
 * Write mode is local-only: it needs `workers: 1` (read-modify-write of one file) and a
 * CI-equivalent build. A workflow-policy check forbids the variable in workflows.
 */
export const measuring = process.env.A11Y_RATCHET_WRITE === "1";

export function readRatchet(): A11yRatchet {
  if (!existsSync(file)) throw new Error("ratchets/a11y.json is missing");
  return JSON.parse(readFileSync(file, "utf8")) as A11yRatchet;
}

/** Raises a recorded maximum when `A11Y_RATCHET_WRITE=1` establishes a baseline. */
export function recordMaximum(
  section: "moderate" | "tabStopsToPrimaryCta",
  key: string,
  count: number,
) {
  const current = readRatchet();
  current[section][key] = Math.max(current[section][key] ?? 0, count);
  const sorted = (record: Record<string, number>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
  current.moderate = sorted(current.moderate);
  current.tabStopsToPrimaryCta = sorted(current.tabStopsToPrimaryCta);
  writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
}
