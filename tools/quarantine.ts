/**
 * Flake quarantine policy (PF-M2-12, docs/master-plan/testing.md section 5). Pure helpers shared by
 * playwright.config.ts (grep-invert for required lanes) and tools/flake-report.ts (policy check).
 * Keep this module free of `import.meta` so Playwright can load it from the config.
 */
import { readFileSync } from "node:fs";

export const QUARANTINE_FILE = "tests/quarantine.json";
export const QUARANTINE_DAYS = 7;
export const QUARANTINE_CAP_SHARE = 0.02;
export const QUARANTINE_CAP_MAX = 5;

export interface QuarantineEntry {
  test: string;
  reason: string;
  since: string;
  deadline?: string;
  issue?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function addDays(date: string, days: number): string {
  const start = new Date(`${date}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}

/** Entries of a parsed quarantine file; anything malformed is reported by `quarantineProblems`. */
export function parseQuarantine(data: unknown): QuarantineEntry[] {
  const list =
    data && typeof data === "object" && Array.isArray((data as { entries?: unknown }).entries)
      ? (data as { entries: unknown[] }).entries
      : [];
  return list as QuarantineEntry[];
}

export function loadQuarantine(file = QUARANTINE_FILE): QuarantineEntry[] {
  return parseQuarantine(JSON.parse(readFileSync(file, "utf8")));
}

/** Cap of section 5: min(2% of tests, 5), never below one entry for a non-empty suite. */
export function quarantineCap(totalTests: number): number {
  return Math.min(Math.ceil(totalTests * QUARANTINE_CAP_SHARE), QUARANTINE_CAP_MAX);
}

/** Problems that fail the policy check: shape, cap and expired deadlines. */
export function quarantineProblems(
  entries: readonly QuarantineEntry[],
  totalTests: number,
  today: string,
): string[] {
  const problems: string[] = [];
  const cap = quarantineCap(totalTests);
  if (entries.length > cap)
    problems.push(
      `quarantine has ${entries.length} entries, over the cap of ${cap} (${totalTests} tests)`,
    );
  const seen = new Set<string>();
  for (const entry of entries) {
    const label = JSON.stringify(entry?.test ?? "?");
    if (typeof entry?.test !== "string" || !entry.test.trim()) {
      problems.push(`${label}: test title is required`);
      continue;
    }
    if (seen.has(entry.test)) problems.push(`${label}: listed twice`);
    seen.add(entry.test);
    if (typeof entry.reason !== "string" || !entry.reason.trim())
      problems.push(`${label}: reason is required`);
    if (typeof entry.since !== "string" || !DATE.test(entry.since)) {
      problems.push(`${label}: since must be YYYY-MM-DD`);
      continue;
    }
    const maximum = addDays(entry.since, QUARANTINE_DAYS);
    if (entry.deadline !== undefined && (!DATE.test(entry.deadline) || entry.deadline > maximum))
      problems.push(
        `${label}: deadline must be a date no later than since + ${QUARANTINE_DAYS} days (${maximum})`,
      );
    const deadline = entry.deadline && DATE.test(entry.deadline) ? entry.deadline : maximum;
    if (today > deadline)
      problems.push(`${label}: past its deadline ${deadline}; fix or delete the test`);
  }
  return problems;
}

const escapeTitle = (title: string) => title.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * Regular expression matching quarantined tests, or undefined for an empty quarantine. Playwright
 * greps the full title path (describe titles, test title, then ` @tag` suffixes), so an entry must
 * start at a word boundary and end the title, allowing only trailing tags.
 */
export function quarantinePattern(entries: readonly QuarantineEntry[]): RegExp | undefined {
  const titles = entries
    .map((entry) => entry.test)
    .filter((test) => typeof test === "string" && test);
  return titles.length
    ? new RegExp(`(?:^|\\s)(?:${titles.map(escapeTitle).join("|")})(?:\\s+@\\S+)*$`)
    : undefined;
}
