import type { Technology } from "@content/technologies";

/**
 * The brands the home page shows on a phone before the full catalogue is expanded (PF-D10).
 * Ordered by what the page leads with: the agent stack, then the languages and platforms
 * behind it. The complete list always stays one tap away and on `/stack`.
 */
export const mobileCatalogueIds = [
  "langchain",
  "langgraph",
  "openai-api",
  "claude-api",
  "python",
  "typescript",
  "fastapi",
  "react",
  "nextjs",
  "nodejs",
  "postgresql",
  "redis",
  "docker",
  "aws",
] as const;

/** The curated technologies in their curated order; ids missing from the catalogue are skipped. */
export function selectMobileCatalogue(catalogue: readonly Technology[]): Technology[] {
  const byId = new Map(catalogue.map((item) => [item.id, item]));
  return mobileCatalogueIds.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
}
