import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface A11yRatchet {
  version: 1;
  /** Highest tolerated moderate or minor node count per `route::rule`, across theme, locale and width. */
  moderate: Record<string, number>;
  /** Highest tolerated tab stops before the primary call to action, per route. */
  tabStopsToPrimaryCta: Record<string, number>;
}

const file = path.resolve("ratchets/a11y.json");
const empty = (): A11yRatchet => ({
  version: 1,
  moderate: {},
  tabStopsToPrimaryCta: {},
});

export const measuring = process.env.A11Y_RATCHET_WRITE === "1";

export function readRatchet(): A11yRatchet {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as A11yRatchet) : empty();
}

/** Raises a recorded maximum; used only with `A11Y_RATCHET_WRITE=1` to establish a baseline. */
export function recordMaximum(
  section: "moderate" | "tabStopsToPrimaryCta",
  key: string,
  n: number,
) {
  const current = readRatchet();
  current[section][key] = Math.max(current[section][key] ?? 0, n);
  const sorted = (record: Record<string, number>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
  current.moderate = sorted(current.moderate);
  current.tabStopsToPrimaryCta = sorted(current.tabStopsToPrimaryCta);
  writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
}
