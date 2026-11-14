import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const CONFIG = "stryker.config.json";
export const DEFAULT_BUDGET_MINUTES = 8;

/** Convert a Stryker-style glob (`*` within a segment, `**` across segments) to a RegExp. */
export function globToRegExp(glob: string): RegExp {
  let source = "";
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i] as string;
    if (char === "*" && glob[i + 1] === "*") {
      source += ".*";
      i += 1;
      if (glob[i + 1] === "/") i += 1;
    } else if (char === "*") source += "[^/]*";
    else source += char.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

/** Whether a repository-relative file matches the positive and not the negated globs. */
export function isMutable(file: string, mutate: string[]): boolean {
  const included = mutate.filter((g) => !g.startsWith("!"));
  const excluded = mutate.filter((g) => g.startsWith("!")).map((g) => g.slice(1));
  return (
    included.some((g) => globToRegExp(g).test(file)) &&
    !excluded.some((g) => globToRegExp(g).test(file))
  );
}

/** Changed files that are in the mutation scope, sorted and de-duplicated. */
export function changedMutableFiles(changed: string[], mutate: string[]): string[] {
  return [...new Set(changed.filter((file) => isMutable(file, mutate)))].sort();
}

export function readMutate(config = CONFIG): string[] {
  return (JSON.parse(readFileSync(config, "utf8")) as { mutate: string[] }).mutate;
}

type Env = Record<string, string | undefined>;
const NULL_SHA = /^0+$/;

/**
 * Base ref for the changed-file diff: --base, then MUTATION_BASE (pull request, merge queue or
 * push `before`), then CI_BASE_SHA. Without any, CI diffs against the previous commit and local
 * runs against origin/develop. An all-zero SHA (new branch push) counts as absent.
 */
export function resolveBase(arg: string | undefined, env: Env): string {
  for (const candidate of [arg, env.MUTATION_BASE, env.CI_BASE_SHA]) {
    if (candidate && !NULL_SHA.test(candidate)) return candidate;
  }
  return env.GITHUB_ACTIONS === "true" ? "HEAD~1" : "origin/develop";
}

function changedFiles(base: string): string[] {
  return execFileSync("git", ["diff", "--name-only", "--diff-filter=ACMR", `${base}...HEAD`], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
}

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

export interface BudgetResult {
  timedOut: boolean;
  status: number | null;
}

/**
 * Run a command in its own process group. When the budget expires the whole group gets SIGTERM,
 * then SIGKILL after `graceMs`, so no Stryker worker outlives the budget.
 */
export function runWithBudget(
  command: string,
  args: string[],
  budgetMs: number,
  graceMs = 15_000,
): Promise<BudgetResult> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: "inherit", detached: true });
    const pid = child.pid;
    let timedOut = false;
    let killTimer: NodeJS.Timeout | undefined;
    const signalGroup = (signal: NodeJS.Signals) => {
      try {
        if (pid) process.kill(-pid, signal);
      } catch {
        // The group already exited.
      }
    };
    const budgetTimer = setTimeout(() => {
      timedOut = true;
      signalGroup("SIGTERM");
      killTimer = setTimeout(() => signalGroup("SIGKILL"), graceMs);
    }, budgetMs);
    child.on("error", () => {
      clearTimeout(budgetTimer);
      clearTimeout(killTimer);
      resolve({ timedOut, status: 1 });
    });
    child.on("close", (status) => {
      clearTimeout(budgetTimer);
      clearTimeout(killTimer);
      // A leftover group member (an ignored SIGTERM, a grandchild) must not survive the run.
      signalGroup("SIGKILL");
      resolve({ timedOut, status });
    });
  });
}

export const STRYKER_BIN = "node_modules/.bin/stryker";

export async function main(args: string[], env: Env = process.env): Promise<number> {
  const base = resolveBase(option(args, "--base"), env);
  const budget = Number(option(args, "--budget-minutes") ?? DEFAULT_BUDGET_MINUTES);
  const concurrency = option(args, "--concurrency");
  const files = changedMutableFiles(changedFiles(base), readMutate());
  if (files.length === 0) {
    console.log(`mutation: no in-scope file changed against ${base}; nothing to mutate.`);
    return 0;
  }
  if (args.includes("--list")) {
    console.log(files.join("\n"));
    return 0;
  }
  console.log(
    `mutation: ${files.length} changed file(s) against ${base}, budget ${budget} min:\n${files.join("\n")}`,
  );
  const strykerArgs = ["run", "--mutate", files.join(",")];
  if (concurrency) strykerArgs.push("--concurrency", concurrency);
  const result = await runWithBudget(STRYKER_BIN, strykerArgs, budget * 60_000);
  if (result.timedOut) {
    console.error(
      `mutation: exceeded the ${budget}-minute budget; failing (files listed are deferred to the nightly run):\n${files.join("\n")}`,
    );
    return 1;
  }
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
