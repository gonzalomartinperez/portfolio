import { setTimeout as delay } from "node:timers/promises";

export type Check = { path: string; lang?: "en" | "es"; kind: "page" | "build-info" };

export const checks: readonly Check[] = [
  { path: "/", lang: "en", kind: "page" },
  { path: "/es", lang: "es", kind: "page" },
  { path: "/cv", lang: "en", kind: "page" },
  { path: "/work", lang: "en", kind: "page" },
  { path: "/build-info.json", kind: "build-info" },
];

const fullSha = /^[0-9a-f]{40}$/;

/** Returns failure messages for one page body; empty means healthy. */
export function pageProblems(html: string, lang: "en" | "es"): string[] {
  const problems: string[] = [];
  if (!/<main[\s>]/.test(html)) problems.push("missing main landmark");
  // Both locales share one root layout, so Spanish pages mark their own subtree.
  if (!(lang === "en" ? /<html[^>]*lang="en"/ : /lang="es"/).test(html))
    problems.push(`missing lang="${lang}"`);
  return problems;
}

/** Validates the build-info document and, when given, the SHA it must report. */
export function buildInfoProblems(body: string, expectedSha?: string): string[] {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return ["build-info is not JSON"];
  }
  const info = value as { sha?: unknown; builtAt?: unknown; version?: unknown };
  const problems: string[] = [];
  if (typeof info?.sha !== "string" || !(fullSha.test(info.sha) || info.sha === "unknown"))
    problems.push("build-info sha is invalid");
  if (typeof info?.builtAt !== "string" || Number.isNaN(Date.parse(info.builtAt)))
    problems.push("build-info builtAt is invalid");
  if (typeof info?.version !== "string" || !info.version)
    problems.push("build-info version is invalid");
  if (expectedSha && info?.sha !== expectedSha)
    problems.push(`build-info sha ${String(info?.sha)} is not the expected ${expectedSha}`);
  return problems;
}

type Fetcher = typeof fetch;

async function get(url: string, fetcher: Fetcher = fetch) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(15_000), redirect: "manual" });
  return { status: response.status, body: await response.text() };
}

export async function runSmoke(base: string, expectedSha?: string): Promise<string[]> {
  const failures: string[] = [];
  for (const check of checks) {
    try {
      const { status, body } = await get(new URL(check.path, base).href);
      if (status !== 200) {
        failures.push(`${check.path}: status ${status}`);
        continue;
      }
      const problems =
        check.kind === "build-info"
          ? buildInfoProblems(body, expectedSha)
          : pageProblems(body, check.lang ?? "en");
      for (const problem of problems) failures.push(`${check.path}: ${problem}`);
    } catch (error) {
      failures.push(`${check.path}: ${error instanceof Error ? error.name : "request failed"}`);
    }
  }
  return failures;
}

export type WaitResult = "reached" | "timeout" | "unknown-sha";

/**
 * Polls build-info with exponential backoff until it reports the expected SHA. An "unknown"
 * SHA keeps polling because the previous build may still be live; it is only reported when
 * the deadline passes with "unknown" as the last value seen.
 */
export async function waitForSha(
  base: string,
  expectedSha: string,
  {
    budgetMs,
    firstDelayMs = 15_000,
    maxDelayMs = 120_000,
    fetcher = fetch,
    sleep = (ms: number) => delay(ms),
  }: {
    budgetMs: number;
    firstDelayMs?: number;
    maxDelayMs?: number;
    fetcher?: Fetcher;
    sleep?: (ms: number) => Promise<unknown>;
  },
): Promise<WaitResult> {
  const deadline = Date.now() + budgetMs;
  let wait = firstDelayMs;
  let lastUnknown = false;
  for (;;) {
    try {
      const { status, body } = await get(new URL("/build-info.json", base).href, fetcher);
      if (status === 200) {
        if (buildInfoProblems(body, expectedSha).length === 0) return "reached";
        lastUnknown = (JSON.parse(body) as { sha?: unknown }).sha === "unknown";
      }
    } catch {
      // Keep polling: the host may be restarting or serving a non-JSON error page.
      lastUnknown = false;
    }
    if (Date.now() + wait > deadline) return lastUnknown ? "unknown-sha" : "timeout";
    await sleep(wait);
    wait = Math.min(wait * 2, maxDelayMs);
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const index = args.indexOf(name);
    return index === -1 ? undefined : args[index + 1];
  };
  const base = option("--base");
  const expectedSha = option("--expect-sha");
  const waitMinutes = Number(option("--wait-minutes") ?? 0);
  if (!Number.isFinite(waitMinutes) || waitMinutes < 0)
    throw new Error("--wait-minutes must be a non-negative number");
  if (!base || !/^https?:\/\//.test(base)) throw new Error("--base <url> is required");
  if (expectedSha !== undefined && !fullSha.test(expectedSha))
    throw new Error("--expect-sha must be a 40-character lowercase hex SHA");
  if (expectedSha && waitMinutes > 0) {
    const result = await waitForSha(base, expectedSha, { budgetMs: waitMinutes * 60_000 });
    if (result === "unknown-sha") {
      console.error(
        "Host build has no SHA; set BUILD_SHA or provide .git (live build-info reports unknown).",
      );
      process.exit(1);
    }
    if (result === "timeout") {
      console.error(`Timed out waiting for build-info sha ${expectedSha}`);
      process.exit(1);
    }
  }
  const failures = await runSmoke(base, expectedSha);
  if (failures.length) {
    for (const failure of failures) console.error(`FAIL ${failure}`);
    process.exit(1);
  }
  console.log(`Live smoke passed: ${checks.length} checks against ${new URL(base).origin}`);
}
