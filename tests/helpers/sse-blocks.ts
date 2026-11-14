// Block fixtures for the rich-response contract (PF-M2-X; assistant-experience.md section 4.2).
// The block union is a v1.x proposal: it is not yet in contracts/assistant-api, so these shapes
// follow the plan table and must be re-checked against the schema when the contract adds `blocks`.

export const blockTypes = [
  "text",
  "citation",
  "project_card",
  "link_chip",
  "fundamentos",
  "follow_ups",
  "notice",
  "feedback",
  "memory_prompt",
] as const;
export type BlockType = (typeof blockTypes)[number];

const repo = "https://github.com/gonzalomartinperez/portfolio";
const sha = "a".repeat(40);

export const firstPartyCitation = {
  type: "citation",
  id: "cit-1",
  title: "Professional profile",
  url: `${repo}/blob/${sha}/content/en/profile.ts`,
  source_type: "code",
  icon_id: "github",
  origin: "first_party",
  path: "content/en/profile.ts",
  start_line: 1,
  end_line: 10,
  commit_sha: sha,
  quote: "Gonzalo builds software with a focus on clear architecture.",
} as const;

export const webCitation = {
  type: "citation",
  id: "cit-2",
  title: "Next.js documentation",
  url: "https://nextjs.org/docs",
  source_type: "web",
  icon_id: "web",
  origin: "web",
} as const;

/** One valid block of every type in the closed union, in the server's fixed order. */
export const blockFixtures: Readonly<Record<BlockType, object>> = {
  text: {
    type: "text",
    id: "blk-text",
    markdown_lite: "Gonzalo builds **clear** software.\n- Public evidence\n- Typed contracts",
    claims: [{ start: 0, end: 36, evidence_ids: ["cit-1"] }],
  },
  citation: firstPartyCitation,
  project_card: {
    type: "project_card",
    id: "blk-project",
    repo: "gonzalomartinperez/portfolio",
    title: "Portfolio",
    summary: "A bilingual portfolio with a public assistant.",
    url: repo,
    stack_icon_ids: ["typescript", "nextjs"],
    role: "Author",
    period: "2026",
  },
  link_chip: {
    type: "link_chip",
    id: "blk-chip",
    label: "Source code",
    url: repo,
    kind: "repo",
    icon_id: "github",
  },
  fundamentos: {
    type: "fundamentos",
    id: "blk-fund",
    items: [{ citation_id: "cit-1", quote: firstPartyCitation.quote }],
    confidence: "high",
  },
  follow_ups: {
    type: "follow_ups",
    id: "blk-follow",
    items: [{ id: "projects", text: "What has Gonzalo built?" }],
  },
  notice: {
    type: "notice",
    id: "blk-notice",
    code: "web_unavailable",
    severity: "info",
    text_ids: [],
  },
  feedback: {
    type: "feedback",
    id: "blk-feedback",
    message_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    reasons: ["incorrect", "outdated", "unhelpful", "other"],
  },
  memory_prompt: {
    type: "memory_prompt",
    id: "blk-memory",
    proposed_facts: [{ key: "interest", value: "frontend architecture" }],
  },
};

export const unsafeMarker = "assistantBlockExecuted";

/** Outside the closed union: must render nothing, never raw HTML. */
export const unknownBlock = {
  type: "hologram",
  id: "blk-unknown",
  html: `<img src="x" onerror="window.${unsafeMarker}=true"><b>RAW-HTML-MARKER</b>`,
  markdown_lite: "RAW-HTML-MARKER",
} as const;

/** Known type, unknown `icon_id`: the icon falls back to a generic glyph, never a remote favicon. */
export const unknownIconCitation = {
  ...webCitation,
  id: "cit-3",
  icon_id: "not-in-the-enum",
} as const;

export const allBlocks = (): object[] => blockTypes.map((type) => blockFixtures[type]);
export const withUnknownBlock = (): object[] => [
  blockFixtures.text,
  unknownBlock,
  blockFixtures.citation,
];
export const webVersusFirstPartyBlocks = (): object[] => [
  blockFixtures.text,
  firstPartyCitation,
  webCitation,
  unknownIconCitation,
];

/** Every hostname the fixtures may point a visitor to; none of them may be fetched as a favicon. */
export const blockHostnames = (blocks: readonly object[]): string[] =>
  [
    ...new Set(
      blocks.flatMap((block) => {
        const url = (block as { url?: string }).url;
        return url ? [new URL(url).hostname] : [];
      }),
    ),
  ].sort();
