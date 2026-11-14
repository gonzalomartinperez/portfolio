/** Identifies the deployed build. Values are inlined at build time by `next.config.mjs`. */
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      sha: process.env.BUILD_INFO_SHA,
      builtAt: process.env.BUILD_INFO_BUILT_AT,
      version: process.env.BUILD_INFO_VERSION,
    },
    { headers: { "Cache-Control": "no-cache" } },
  );
}
