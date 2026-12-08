/**
 * Browser-safe environment reads (guard rule G6): only `NEXT_PUBLIC_*` names live here, written as
 * static member expressions so Next.js can inline them into client chunks.
 */
export const publicEnv = {
  assistantApiUrl: process.env.NEXT_PUBLIC_ASSISTANT_API_URL,
};
