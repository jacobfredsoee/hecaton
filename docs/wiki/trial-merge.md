---
title: The trial merge
summary: How the app finds the files a pull request's head conflicts in with the default branch, in the repo's own folder and touching no checkout, and what it needs.
updated: 2026-12-31
---

## What it does

The trial merge (#218) tells which files a pull request's head conflicts in
with the default branch, so a conflict goes to whoever wrote those files
([[fixes-and-conflicts]]). It lives
with the checkout slots in `src/main/checkouts/` ([[checkout-slots]]), but it
runs in no slot.

## Where the code is

- `src/main/checkouts/trial-merge.ts`: `trialMerge(repoPath, defaultBranch,
  head)`, and its result type `TrialMerge`: the files in conflict, none for a
  clean merge, or why it could not be done.
- `src/main/pairs/service.ts`: runs it for `decideTeam` and keeps the result
  in `trialMerges` ([[fixes-and-conflicts]]).
- Tests: `src/main/checkouts/trial-merge.test.ts`.

## How it works

It runs in the repo's own folder, never in a slot: `git fetch --quiet
origin`, a check that the head commit is there (`git cat-file -e
<head>^{commit}`), then
`git merge-tree --write-tree --name-only -z --no-messages origin/<default branch> <head>`,
which prints the merged tree and the files that conflict. It writes objects to
the repo's object store and the fetch moves `origin/` refs, which every
worktree shares, but it touches no checkout: no branch, no index and no
working file, the main checkout's included. Only a full commit id, of 40 or
64 hex characters, is passed as the head, so nothing from GitHub reaches git
as an option. It needs git 2.38 or later. When it cannot be done, the worker
gets the usual conflict line, with "The trial merge could not be done:" and
why.

## Decisions

Nothing yet.

## Gotchas

- Nothing checks the git version. With git older than 2.38, every trial merge
  fails and the worker gets the conflict line with the reason.
- The trial merge fetches branches only, so the head of a pull request from a
  fork is usually not there: "The commit <sha> is not in the repo after the
  fetch."

## Known debt

Nothing yet.
