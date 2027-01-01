---
title: Checkout slots
summary: The working copies teams use, worktree or main checkout, how one is prepared on an issue's branch, released after a merge or freed after a stop, made again when its folder is gone, how a git failure in them becomes text, the trial merge, and when a repo needs `core.longpaths` on Windows.
updated: 2027-01-01
---

## What it does

A checkout slot is a working copy that one team uses at a time: a git
worktree, or the repo's own checkout. Each running team has its own, so teams
in one repo do not touch each other's files, and the worker and the reviewer
of a team share it, in turns (decisions 11 and 12, see [[decisions]]). The
app prepares a slot on the issue's branch when a team starts, gives it back
after the merge, and keeps worktrees afterwards, with their installed
dependencies and build caches. Giving back a worktree after the app's merge
also fast-forwards the repo's own folder to the merged default branch when it
safely can ([[repo-folder-after-merge]]). A team that clarifies an issue has
no slot: its planner runs in the project's base folder ([[team-records]]).

The trial merge, which tells whose files a conflict is in, also lives here,
though it runs in no slot.

## Where the code is

- `src/main/checkouts/slots.ts`: `SlotManager`, one per project, with
  `acquire`, `prepare`, `release` and `free`; the types `Slot`, `SlotKind`
  and `FolderUpdate` ([[repo-folder-after-merge]]); the errors
  `SlotLimitError`, `DivergedBranchError` and `DirtyCheckoutError`;
  `excludeFile`, the pure function that finds the repo's exclude file; and
  `gitCommand` and `gitError`, how a git failure becomes text. Every change
  goes through one queue per project, and the registry is
  `slots/<project-id>.json` ([[data-on-disk]]).
- `src/main/checkouts/branch.ts`: `issueBranch`, the branch name
  `hecaton/<number>-<slug>`, from a slug of the title of at most 40
  characters, or `issue`.
- `src/main/checkouts/trial-merge.ts`: `trialMerge(repoPath, defaultBranch,
  head)`.
- `src/main/pairs/assignment.ts`: `defaultAssignment` picks the kind of slot.
- `src/main/pairs/service.ts`: Start acquires and prepares the slot and frees
  it if the start fails; `cleanUp` releases it after a merge, from the steps
  of `decideCleanup` in `src/main/pairs/cleanup.ts`; Stop frees it; the
  trial merge is run from here for `decideTeam`.
- `src/main/roles/builtin.ts`: `continueKickoff`, the worker's first prompt
  when its branch already has work.
- Tests: `src/main/checkouts/slots.test.ts`, `branch.test.ts` and
  `trial-merge.test.ts`, `src/main/pairs/cleanup.test.ts`, and
  `e2e/pairs.spec.ts` and `e2e/cleanup.spec.ts`.

## How it works

**The two kinds.** Which kind a team gets comes from its assignment, which
takes it from the project's settings ([[project-settings]]).

- **Worktree slot:** `<repo>/.claude/worktrees/hecaton-<n>`, with the lowest
  `n` that is free. The app adds `.claude/worktrees/` to the repo's
  `.git/info/exclude`, which is local and changes nothing in the repo. It
  finds that file in the git dir that `git rev-parse --git-common-dir`
  prints: a path relative to the repo, such as `.git`, which `excludeFile`
  joins onto the repo's path, or a full path, taken as it is. On Windows git
  prints a full one with a drive, such as `C:/code/app/.git` ([[full-paths]]).
- **Main slot:** the repo's own checkout. Only with
  `firstPairUsesMainCheckout` on, and only while no other active team in that
  repo uses it; otherwise the team gets a worktree.
- A repo has at most `pairsAtOnce` slots of both kinds together. A free slot
  of the right kind is used before a new one is made. Worktree slots are made
  when a team first needs one and are never removed.

**The slot on the team's record.** Start acquires the slot and saves it on
the team's record (`slot`: its `id`, `kind` and `path`) before it prepares
the branch, and so before the team's first agent starts. Every later start of
the team's agents, a step, a restart or a planner, reads the checkout from
the record: the brief's `{{checkout}}` and the edit guard's are both
`record.slot.path` ([[brief-values]], [[edit-guard]]). A team that clarifies
has none ([[team-records]]).

**Preparing a slot for an issue**

1. `git fetch --quiet --prune origin`, so a branch deleted on GitHub, for
   example after a merge, leaves no stale `origin/` ref to continue from.
2. Find where the branch `hecaton/<number>-<slug>` starts. If it exists, it is
   continued as it is, never reset:
   - only here, or here and ahead of origin: the local branch;
   - only on origin, or here and behind origin: origin's tip, so nothing here
     is lost;
   - moved on both sides: refused, with how many commits each side has that
     the other lacks: "The branch X has diverged: 2 commits here are not on
     origin, and 1 commit on origin is not here. The app will not pick one
     side. Bring them together, then start again.";
   - nowhere: the default branch on origin, as a new branch.
3. Worktree slot: remove untracked files that are not ignored, then check the
   branch out at that point, dropping any local changes. Ignored files, such
   as installed dependencies, stay.
4. Main slot: refuse if `git status` shows any change, untracked files
   included, with "<repo> has uncommitted changes, so the app will not switch
   it:" and the changes; otherwise check out the same.

When the branch already existed, the worker's kickoff says so: read the
branch's commits and any open pull request from it, and carry on. If a pull
request is open from it, the worker continues that one and reports
`pr-opened` for it, so the reviewer starts as usual; it does not open a
second one.

**Releasing a slot after a merge.** After a fetch, a worktree slot is checked
out detached on the default branch on origin, with `--force`, so changes not
committed are dropped; a main slot is switched back to the default branch and
fast-forwarded. The local branch is deleted only if its tip is the merged pull
request's head commit, or comes before it. A branch with commits the merge did
not have, or whose merged commit is not known here, is kept, and the
`cleaned` event says so with `branchDeleted: false`. A worktree slot's
release also fast-forwards the repo's own folder when it safely can, and the
`folder` that `release` returns says what became of it: `null` after a main
slot ([[repo-folder-after-merge]]).

**Git's errors.** `gitCommand` runs git with an argument array through
`platform`'s `run`. When git exits with an error, it throws "git <command>
failed in <folder>: " with the first line of git's stderr, or the
`CommandError`'s message when stderr is empty, and keeps that
`CommandError`, with the whole stderr, as its `cause`. Any other failure,
such as git not found or a timeout, is thrown as the `CommandError` itself.
That message is what the clean-up's attention shows when a main slot's
release fails. `gitError` reads the `cause` instead and gives git's own first
line that is not a `hint:` line, without the command and the folder, or,
with no such line, the error's message: the reason the timeline gives when
git would not fast-forward the repo's own folder.

**After a stop, or a start that failed,** the slot is freed without being
reset: a worktree's HEAD is detached, with its files left as they are, so
another worktree can check that branch out later, and the main checkout is
left exactly as it is. The branch is kept, since it may hold commits that were
never pushed. Changes not committed in a worktree are dropped when the
worktree is next prepared for an issue. Stop says so when it asks you to
confirm: "Changes not committed in its worktree are discarded when the
worktree is used again."

**A slot held by a team that is gone,** or that is no longer starting or
running, is free to `acquire`: a new team takes it over as it is, without
detaching its worktree first, and preparing it checks out the new branch.
Until then the registry still names the old team as its holder: nothing
frees such slots ahead of time.

**A worktree whose folder is gone (#187),** for example after a clean-up by
hand, is made again at the same path when a team next needs it. The app tells
by the slot's `.git` file, not by the folder: in a folder that lost it, for
example to an `rm -rf` stopped partway, git would find the repo's own checkout
above it and switch that. Before preparing such a slot, the app runs
`git worktree prune`, so git forgets a worktree whose folder was deleted
without `git worktree remove`, and adds the worktree again, detached on the
default branch on origin. The slot keeps its id and path. A folder that still
has files in it is not replaced, and the team fails with git's "already
exists"; those files are not the app's to change. Releasing or freeing such a
slot prunes the same way instead of checking out, so a merged branch can
still be deleted and the slot is freed. A new worktree never takes a folder
already on disk, such as one left from a lost slot registry.

**Slots isolate files only.** Simulators and local ports are shared by the
whole machine, so a project whose checks need them should keep `pairsAtOnce`
at 1.

**The trial merge (#218)** tells which files a pull request's head conflicts
in with the default branch, so a conflict goes to whoever wrote those files
([[fixes-and-conflicts]]). It runs in the repo's own folder, never in a slot:
`git fetch --quiet origin`, a check that the head commit is there
(`git cat-file -e <head>^{commit}`), then
`git merge-tree --write-tree --name-only -z --no-messages origin/<default branch> <head>`,
which prints the merged tree and the files that conflict. It writes objects to
the repo's object store and the fetch moves `origin/` refs, which every
worktree shares, but it touches no checkout: no branch, no index and no
working file, the main checkout's included. Only a full commit id is passed
as the head, so nothing from GitHub reaches git as an option. It needs git
2.38 or later. When it cannot be done, the worker gets the usual conflict
line, with "The trial merge could not be done:" and why.

## Decisions

- 2026-12-12 (#64): starting an issue again continues from its existing
  branch as it is, also one already pushed with a pull request, so the work
  already done carries on. A branch moved both here and on origin is refused:
  the app never picks a side silently. Decided by Jacob. Ruled out: branching
  anew from the default branch, and refusing to start over a kept branch, the
  rule before.
- 2026-12-28 (#460): `excludeFile` is an exported pure function, given the
  platform, so a `C:/...` git dir is tested without a Windows repo. On a Mac
  such a path is relative, so a test through `SlotManager` with a fake git
  would write into the test's working folder. Ruled out: that test; and
  `git rev-parse --path-format=absolute --git-common-dir`, which would leave
  nothing to check, since the issue asked for the platform check with both
  forms tested.

## Gotchas

- The app installs nothing in a slot and links nothing into it. Installed
  dependencies, such as this repo's `node_modules`, are the worktree's own
  folder, made by whoever installs them there and kept across teams like every
  ignored file. So `npm ci` in a slot, which deletes `node_modules` first,
  touches no other checkout.
- **Long paths on Windows.** This repo needs no `core.longpaths`. With it
  unset, and Windows' own `LongPathsEnabled` at 0, `npm ci` and git work in a
  slot: the longest path there, in `node_modules`, had 175 characters, with a
  58-character slot folder. Git fails only once a path of its own passes
  Windows' limit of 260: `git worktree add` then says "cannot create
  directory", and `git worktree remove` "Filename too long". With
  `git config core.longpaths true` the same `git worktree add` worked. A repo
  with much deeper files needs it (git 2.56.0, 2027-01-01, #464).
- `continued` means the branch exists, not that it has work: a team stopped
  before its first commit leaves a branch at the default branch's tip, and the
  next start still says it "already has work".
- The branch name comes from the issue's title at the start. After a rename
  the issue gets a new branch, and the old one is neither continued nor
  removed.
- A team that merged but is not cleaned up yet is not active, so a team
  starting in the same repo can take over its slot. That team's clean-up then
  skips the release: its branch is not deleted, and `cleaned` has
  `branchDeleted: null`.
- The release of a main slot fails if local edits overlap the default branch
  or the local default branch has moved away from origin. The team then shows
  "Cleaning up after the merge failed: ... Fix it, and the app tries again."
  A worktree slot's release never fails over the repo's own folder
  ([[repo-folder-after-merge]]).
- Nothing checks the git version. With git older than 2.38, every trial merge
  fails and the worker gets the conflict line with the reason.
- The trial merge fetches branches only, so the head of a pull request from a
  fork is usually not there: "The commit <sha> is not in the repo after the
  fetch."
- The release deletes a branch only for a merged head of 7 to 40 hex
  characters, while the trial merge also takes a 64-character one.

## Known debt

- 2026-12-31 (#579): `gitCommand` in `src/main/checkouts/slots.ts` still
  takes git's first stderr line for its message, which for a default branch
  that diverged is a `hint:` line. A main slot whose fast-forward fails then
  shows "git merge failed in ...: hint: Diverging branches ..." in
  "Cleaning up after the merge failed". It was so before #578; the hint skip
  in `gitError` could serve that message too.
- 2026-12-28 (#562): the Windows case of the `excludeFile` test in
  `src/main/checkouts/slots.test.ts` builds its expected path with the host's
  `join` too. It shows which folder is picked, but not how Windows joins the
  path.
