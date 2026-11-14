import { execFileSync, spawnSync } from "node:child_process";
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

function main(args: string[]): number {
  const base = option(args, "--base") ?? process.env.CI_BASE_SHA ?? "origin/develop";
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
    `mutation: ${files.length} changed file(s), budget ${budget} min:\n${files.join("\n")}`,
  );
  const strykerArgs = ["stryker", "run", "--mutate", files.join(",")];
  if (concurrency) strykerArgs.push("--concurrency", concurrency);
  const result = spawnSync("npx", strykerArgs, {
    stdio: "inherit",
    timeout: budget * 60_000,
    killSignal: "SIGTERM",
  });
  if (result.error && (result.error as NodeJS.ErrnoException).code === "ETIMEDOUT") {
    console.error(
      `mutation: exceeded the ${budget} min budget (PF-D30). Deferred to the nightly full run:\n${files.join("\n")}`,
    );
    return 1;
  }
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
