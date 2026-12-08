import "server-only";

/**
 * Server-only environment reads (guard rule G6); client modules can never reach this file.
 * Every access stays a static member expression so Next.js inlines the `next.config.mjs` values.
 */
export const env = {
  assistantEnabled: process.env.ASSISTANT_ENABLED,
  analyticsEnabled: process.env.ANALYTICS_ENABLED,
  analyticsIngestUrl: process.env.ANALYTICS_INGEST_URL,
  buildSha: process.env.BUILD_INFO_SHA,
  buildTime: process.env.BUILD_INFO_BUILT_AT,
  buildVersion: process.env.BUILD_INFO_VERSION,
};
