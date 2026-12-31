---
title: The repo's own folder after a merge
summary: How the clean-up after the app's merge of a worktree team fast-forwards the repo's own folder to the merged default branch when it safely can, when it leaves the folder as it is, and how the timeline says which.
updated: 2026-12-31
---

## What it does

A team in a worktree slot never touches the repo's own folder, the repo's
checkout in your project ([[projects-and-repos]], [[checkout-slots]]). Project roles, their skills and their
drawings are read from that folder ([[project-roles]], [[skills]]). So after
the app merges such a team's pull request, the clean-up fast-forwards the
repo's own folder to the merged default branch when it safely can, and a
merged change to a project role reaches every project that has it within a
few seconds, through the 5-second read of the folder, with no `git pull`.

When it cannot safely do so, it leaves the folder exactly as it is, and the
clean-up ends as it would have. The `cleaned` event says which, and the
timeline shows it with the clean-up ([[event-log]]).

## Where the code is

- `src/main/checkouts/slots.ts`: `SlotManager.release`, which calls the
  private `fastForwardFolder` after a worktree slot is checked out, or
  forgotten when its folder is gone; the type
  `FolderUpdate`; and `gitError`, git's line for a refusal.
- `src/main/pairs/service.ts`: `cleanUp`, which writes `folder` into the
  `cleaned` event.
- `src/main/pairs/describe.ts`: `folderText`, the timeline's words, used by
  `appText` for `cleaned`.
- Tests: the block "the repo's own folder, after a worktree slot is released
  (#578)" in `src/main/checkouts/slots.test.ts`, "the repo's own folder after
  the merge (#578)" in `src/main/pairs/service.test.ts`, and the `cleaned`
  timeline case in `src/main/pairs/describe.test.ts`.

## How it works

**When.** Only in the release that the clean-up after the app's own merge
runs, from the Merge button or auto-merge ([[merging]]), and only for a team
that used a worktree slot. A main slot is switched to the default branch and
fast-forwarded as before ([[checkout-slots]]), and its `folder` is `null`.

**The steps**, in `fastForwardFolder`, after the fetch the release already
does, in the repo's own folder:

1. `git branch --show-current`: the folder must be on the default branch.
   Otherwise `{ updated: false, reason: 'branch', branch }`, with `branch`
   `null` for a detached HEAD.
2. `git status --porcelain --untracked-files=no`: no change to a tracked
   file, staged or not. Untracked files are fine. Otherwise
   `{ updated: false, reason: 'changes' }`.
3. `git merge --quiet --ff-only origin/<default branch>`:
   `{ updated: true }`. If git refuses, such as for an untracked file in the
   way or a local default branch with commits origin lacks, the folder is
   left as it was: `{ updated: false, reason: 'refused', error }`, with
   git's first line that is not a `hint:` line ([[checkout-slots]], "Git's
   errors").

That result is a `FolderUpdate`. Never a merge commit, a reset, a stash or a
checkout. Any failure, even of the first command, becomes `refused`, so the
folder never fails the release: the branch is still deleted and the slot
freed, and the team ends `done` with no attention.

**The event.** `cleanUp` writes `folder` into `cleaned`: the repo as
`owner/name`, `defaultBranch`, and the `FolderUpdate`. It is `null` after a
main slot, and when this run did not release the slot, the same case in which
`branchDeleted` is `null`.

**The timeline.** "Cleaned up. " followed by one of:

- "Updated the folder of o/app to the merged main."
- "Left the folder of o/app as it is: it is on branch my-work, not main."
- "Left the folder of o/app as it is: it is on a detached HEAD, not main."
- "Left the folder of o/app as it is: it has changes not committed."
- "Left the folder of o/app as it is: git could not fast-forward it: fatal:
  Not possible to fast-forward, aborting."

No period is added after git's line, which already ends in `.` or `:`. With
`folder: null`, or none in a log from before #578, the line stays
"Cleaned up".

## Decisions

- 2026-12-31 (#578): after the app merges a team's pull request from a
  worktree slot, the release fast-forwards the repo's own folder to the
  merged default branch, only when it is on that branch with no changes to
  tracked files, and only with `--ff-only`, so a merged project role or role
  pack reaches its projects without a pull. Decided by Jacob: "It only
  updates after a merge and is then fast-forwarded." It lives in `release`,
  which already has the fetch and the queue, and never fails it. Ruled out:
  a separate clean-up step in `decideCleanup`, which would add a step and its
  resume logic; updating after a merge outside the app, or on a timer; a
  merge commit, reset, stash or checkout of another branch; and changing
  `gitCommand`'s own message to skip `hint:` lines, which every other git
  failure's text uses.
- 2026-12-31 (#578): a detached HEAD is a fifth form, under
  `reason: 'branch'` with `branch: null`. No period follows git's line, as
  other app text leaves an embedded error as it is. Ruled out: the period the
  issue's fourth form ends with, which would give "aborting..".

## Gotchas

- A pull request merged on GitHub, or any other change on origin, does not
  update the folder: only the app's own merge is cleaned up ([[merging]]).
  Pull there by hand.
- Only the merged pull request's repo is updated, not the project's other
  repos.

## Known debt

- 2026-12-31 (#579): a fast-forward with nothing to do, when the folder is
  already at origin's default branch, still reports `updated: true`,
  "Updated the folder ...". It is true of where the folder ends up.
- 2026-12-31 (#579): a `post-merge` hook in the repo's own folder now also
  runs after a worktree team's merge, as it already did after a main slot's.
- 2026-12-31 (#579): when git refuses for an untracked file in the way, the
  timeline line ends in git's colon: "... would be overwritten by merge:". It
  reads as unfinished, but adding a period would double the one other git
  lines end in.
