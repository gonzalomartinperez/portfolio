---
name: resume-refactor
description: Use when continuing the master refactor from a fresh session, asking what the next milestone item is, or checking which roadmap tasks are done, in progress or blocked. Not for implementing the task itself (use implement-task), writing new plans, or release verification.
metadata:
  owner: gonzalomartinperez
  last-reviewed: 2026-11-14
  version: 1.0.0
---

# Resume Refactor

Read-only orientation: Read, git and `gh` reads only. Binding owner decisions win over any other doc.

## Checklist

- [ ] `docs/master-plan/RESUME.md`, `progress.md` and `owner-decisions.md` read in that order.
- [ ] No half-done PR or worktree overlooked.
- [ ] Next task is the first `in-progress` row with an open PR, else the first `todo` row whose Depends are `done`.
- [ ] Owner inputs and blockers listed, never assumed.

## Steps

1. `git fetch -q && git status -sb && git worktree list && git tag --list 'checkpoint/*'`.
2. Read `docs/master-plan/RESUME.md`, then `docs/master-plan/progress.md` (current state, in-flight tasks),
   then `docs/master-plan/owner-decisions.md` and `owner-decisions-existing.md`.
3. Find merged work: `git log origin/develop --oneline --grep 'PF-M'` and
   `gh pr list --state all --search 'PF-M in:title' --json number,title,state,headRefName`.
4. Open `docs/master-plan/roadmap.md`, find the task row (ID, depends, files, exit check) and confirm each
   dependency is `done (PR #, SHA)`.
5. Local-only stacks: if `progress.md` says work is unpushed, name the branch tip and the merge order.
6. Read only the task-specific documents the row cites (`skills.md`, `testing.md`, `ci-cd.md`, ...).
7. Hand the task to `implement-task`; do not start editing from this skill.

## Verify, fix, re-verify

Cross-check the chosen task against three sources (roadmap row, git log, PR list). If they disagree, the
merged git history wins; report the stale doc row instead of editing it. Repeat until all three agree.

## Output template

```text
Milestone: <M#>   develop: <sha>   checkpoint: <tag>
Done: <task IDs>   In flight: <task ID, PR, branch>
Next task: <ID> - <title>   Depends: <all done | blocked by ...>
Exit check: <from roadmap>   Owner inputs needed: <list | none>
Stale docs: <rows that disagree with git>
```
