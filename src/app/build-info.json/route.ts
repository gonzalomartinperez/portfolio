import { env } from "@config/env.server";

/** Identifies the deployed build. Values are inlined at build time by `next.config.mjs`. */
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      sha: env.buildSha,
      builtAt: env.buildTime,
      version: env.buildVersion,
    },
    { headers: { "Cache-Control": "no-cache" } },
  );
}
