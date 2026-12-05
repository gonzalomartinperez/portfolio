/**
 * The only module that reads `process.env` (guard rule G6). Every access stays a static member
 * expression so Next.js can inline `NEXT_PUBLIC_*` and the `next.config.mjs` build values.
 */
export const env = {
  assistantEnabled: process.env.ASSISTANT_ENABLED,
  analyticsEnabled: process.env.ANALYTICS_ENABLED,
  analyticsIngestUrl: process.env.ANALYTICS_INGEST_URL,
  assistantApiUrl: process.env.NEXT_PUBLIC_ASSISTANT_API_URL,
  buildSha: process.env.BUILD_INFO_SHA,
  buildTime: process.env.BUILD_INFO_BUILT_AT,
  buildVersion: process.env.BUILD_INFO_VERSION,
};
