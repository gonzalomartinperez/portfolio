# Repository skill discovery

[Agent contract](../../AGENTS.md#working-agreement) · [Development workflow](../how-to/develop.md)

The sixteen repository skills support ordinary task wording. Their canonical `name` and
`description` frontmatter lives in `.agents/skills/`; `.claude/skills/` contains
relative symlinks to those canonical directories. No skill is explicit-only. Codex's
implicit invocation policy is enabled by default; there is no local override that
turns it off. The descriptions distinguish the workflows and their near-miss exclusions.

| Example request without a skill command | Relevant procedure | Scope preserved |
| --- | --- | --- |
| “Plan a keyboard-accessible comparison section; do not implement it yet.” | [specify-feature](../../.agents/skills/specify-feature/SKILL.md) | Specification and plan only. |
| “Implement the approved comparison section.” | [implement-task](../../.agents/skills/implement-task/SKILL.md) | Requested implementation through the per-PR pipeline. |
| “Find why the Spanish homepage flashes on locale changes; diagnosis only.” | [debug-issue](../../.agents/skills/debug-issue/SKILL.md) | Reproduce and explain; no unsolicited fix. |
| “Review this diff for accessibility regressions.” | [review-change](../../.agents/skills/review-change/SKILL.md) | Read-only review. |
| “Evaluate the proposed dependency update; do not apply it.” | [update-dependencies](../../.agents/skills/update-dependencies/SKILL.md) | Compatibility evaluation, not an upgrade or merge. |
| “Verify the release candidate; do not merge or tag.” | [verify-release](../../.agents/skills/verify-release/SKILL.md) | Release gate and version contract, without publishing. |
| “Run the axe and keyboard audit on every route.” | [audit-accessibility](../../.agents/skills/audit-accessibility/SKILL.md) | Route audit, not a diff review. |
| “Update the About copy in both languages from the approved facts.” | [change-content](../../.agents/skills/change-content/SKILL.md) | One bilingual edit, not the M6 refresh. |
| “Which refactor task is next?” | [resume-refactor](../../.agents/skills/resume-refactor/SKILL.md) | Orientation from RESUME and git, no edits. |

The other catalog skills are `score-repo`, `write-adr`, `audit-visual`, `audit-performance`,
`evolve-design-system`, `animate-scene` and `refresh-contract`; `refresh-copy` arrives with M6. Each
description starts with "Use when" and ends with the near-miss exclusions ("Not for").
Each skill carries `evals/triggers.json` (positive and near-miss negative queries with a fixed
train/validation split) and `evals/evals.json`; running them needs model calls and is a separate protocol
described in [skills](../master-plan/skills.md#3-activation-evals).

Select the procedure that matches the requested work. A narrow text correction
does not automatically require planning, a full security audit or dependency
maintenance. A combined assignment may use multiple procedures at the relevant
stages without loading every skill in advance.

## Sessions launched from the workspace parent

The host's native catalog depends on its discovery roots and session lifecycle.
Reading a checkout does not prove that the host indexed its skills or refreshed
an already-running session. The local fallback in `AGENTS.md` therefore applies
after the agent identifies this repository: inspect the frontmatter summaries,
select the matching procedure, and read that procedure before acting. Claude's
entrypoint imports the same agent contract and its skill symlinks resolve to
`../../.agents/skills/<name>`.

This fallback needs no global installation, copied skill, parent-workspace edit,
restart, environment change or manual `$` invocation. It supplies repository
instructions when native discovery is unavailable; it does not change host code
or guarantee that a skill appears in the host UI.

## Validation boundaries

Run `npm run test:skills` to validate canonical frontmatter, trigger/output eval
fixtures, the 120-line body cap, the `npm run` commands and links in each body, and every relative symlink. Repository tests also check that no
explicit-only invocation flag was introduced. Review the examples above for
routing and authority boundaries. Those checks validate repository configuration
and local instructions. They are not an independent live-host selection test or
proof of a native catalog refresh.
