import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export type BuildInfo = { sha: string; builtAt: string; version: string };

const fullSha = /^[0-9a-f]{40}$/;

function gitHead(): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5_000,
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * Identify a build without ever failing it. Hosting may build without a `.git` directory, so
 * the SHA falls back from explicit variables to git and finally to "unknown". Only a full
 * lowercase SHA-1 is accepted; any other value is ignored rather than echoed.
 */
export function resolveBuildInfo({
  env = process.env,
  readHead = gitHead,
  now = new Date(),
  version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))
    .version as string,
}: {
  env?: Record<string, string | undefined>;
  readHead?: () => string | undefined;
  now?: Date;
  version?: string;
} = {}): BuildInfo {
  const candidates = [env.BUILD_SHA, env.GITHUB_SHA, readHead()].map((value) =>
    value?.trim().toLowerCase(),
  );
  const sha = candidates.find((value): value is string => !!value && fullSha.test(value));
  return { sha: sha ?? "unknown", builtAt: now.toISOString(), version };
}
