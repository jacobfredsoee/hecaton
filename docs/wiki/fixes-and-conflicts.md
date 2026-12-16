---
title: Fixes and conflicts
summary: How the app brings an agent back when a pull request cannot merge, failed checks or a conflict with the default branch, when such a fix is due, the checks limit, and how a conflict goes to whoever wrote the files, worked out by a trial merge, with the docs redo and the hold it brings.
updated: 2026-12-16
---

## What it does

A pull request that is approved can still fail its checks or conflict with
the default branch, and an approved worker stops, as its role says. So the
app brings back an agent that can fix it, with a fixed line: a fix (#88).
Failed checks go to the agent that reported the pull request, the worker. A
conflict goes to whoever wrote the files that conflict (#218, decision 39,
see [[decisions]]): the worker, or once the librarian has pushed to the pull
request, the librarian for the docs. A fix is not a review round. After
three fixes for failed checks on one pull request, the team needs you.

A fix is one of the [[hand-offs]], delivered as they all are. The merge
gates that a fix opens again are on [[merge-gates]].

## Where the code is

- `src/main/pairs/team.ts`: `decideTeam`, its fixes and the redo;
  `conflictHandoff`, who a conflict goes to with which line;
  `checksFailedOnHead`; `PullRequestHead`; `CHECK_FIX_LIMIT`; `atRest`.
- `src/main/pairs/conflicts.ts`: `isDoc`, `conflictSide` and
  `ConflictSide`.
- `src/main/pairs/hold.ts`: `owedRedo`, and `mergeHold`, which holds the
  merge for the redo.
- `src/main/checkouts/trial-merge.ts`: `trialMerge` ([[checkout-slots]]).
- `src/main/roles/builtin.ts`: `fixLine` and `FixKind`.
- `src/main/pairs/service.ts`, on `PairService`: `advance` reads the gates
  first (`updateGates`), runs the trial merge when `decideTeam` asks for it,
  keeps it in `trialMerges`, and logs why the files could not be worked out.
- Tests: `src/main/pairs/team.test.ts`, `conflicts.test.ts`,
  `hold.test.ts`, `src/main/checkouts/trial-merge.test.ts`, "when the pull
  request cannot merge (#88)" and the #218 cases in `service.test.ts`, and
  `e2e/fixes.spec.ts` ([[end-to-end-tests]]).

## How it works

**When a fix is due.** Once per head commit, and only once every agent at
review has given its verdict on the head last reported with `pr-opened` or
`pr-updated`, and no agent that takes turns in the team's checkout is at
work: not one at review, not one at the after step (#217), and not the
worker either, since a conflict may go to the librarian. A stopped session
is not at work. The team shares one checkout, in turns (decision 12), so no
agent is sent to change files while another reviews them or writes. The
taskmaster and a question librarian take no turns: they work in the base
folder ([[agent-session-state]]). Failed checks found during a review wait
for its verdict. With nobody at review (#198), a fix is due as soon as
nobody works ([[teams]]). The head is the pull request as the merge gates
last read it, which a run reads before its hand-offs ([[reconciler]]).

**Failed checks** are due when every check that counts on the head has
finished and one failed or was cancelled (`checksFailedOnHead`). They stay
with the agent that reported the pull request, whoever pushed the head: the
app cannot tell a failure in the docs from one in the code, and the worker
can fix both. Its line is "Checks failed on PR #12. Read them and fix."
After `CHECK_FIX_LIMIT`, three such hand-offs on one pull request, the next
is not delivered: the team needs you with the checks limit, "Checks failed
on PR #12 again, after 3 hand-offs to fix them. No more are delivered for
them. Read the checks and decide how to go on." With the project's Checks
gate off (#197), a failed check stops no merge, so it is never handed off
and there is no checks limit: the checks are not read at all. A conflict is
handed off as before.

**In what order.**

- A verdict and a fix on the same head are both delivered, the verdict
  first: each session gets one hand-off per run ([[hand-offs]]).
- A conflict comes before failed checks on the same head, since updating
  the branch may fix them: failed checks are not handed off while a
  conflict on the same head is still to be, so two agents are never sent to
  the checkout at once.
- A fix is not a review round. The agent pushes and reports `pr-updated`,
  the reviewer is handed the new head as usual, and an approval of the old
  head no longer counts ([[approval]]).
- Conflicts have no limit. At the round limit, nothing is handed off until
  the planning round is over ([[round-limit]]).
- The default branch failing is never handed to the team: no one in it can
  fix it. It closes Main healthy, and is said once for the project
  ([[stuck]]).

**Conflicts (#218).** Each role resolves what it wrote. A pull request has
changes to the docs only once an agent at the after step, the librarian, has
pushed to it ([[path]]), so before that every conflict is the worker's,
with the usual line, and the app works nothing out.

- **The trial merge.** Once the librarian has pushed, a conflict on a head
  waits, when its hand-off is due, for a trial merge of that head with the
  default branch, in the repo's own folder ([[checkout-slots]]).
  `decideTeam` asks for it (`lookUpConflict`), `advance` runs it, keeps what
  it found in memory by head commit, and decides again: one trial merge per
  head commit, and one more after a restart only if the hand-off is still
  due.
- **Docs and code.** A doc is a file in the project's wiki folder
  (`wikiFolder`, `docs/wiki` by default, [[project-settings]]), in `docs/`,
  or a Markdown file in the repo's top folder, such as `README.md`.
  Everything else is code, also Markdown in other folders, such as
  `resources/roles/worker.md`. `isDoc` decides a file, and `conflictSide`
  the conflict: `docs`, `code` or `both`.
- **Who gets which line.** The lines (`fixLine`) name no file.

  | Conflicting files | To | Line |
  | --- | --- | --- |
  | Docs only | the librarian that pushed last | `PR #<n> conflicts with <default branch> in the docs. Update the branch and push.` |
  | Code only, or any before the librarian has pushed | the agent that reported the pull request, the worker | `PR #<n> conflicts with <default branch>. Update your branch and push.` |
  | Both | the worker | `PR #<n> conflicts with <default branch> in code and in docs. Update your branch, take <default branch>'s side of the docs, and push.` |
  | Both, afterwards | the librarian that pushed last | `PR #<n> was updated from <default branch>, and your changes to the docs were dropped where they conflicted. Redo them on the new head and push.` |

- **The redo.** After the "both" line, once every agent whose approval
  counts has approved the worker's push (in a team where no approval
  counts: once the worker has reported its push), the librarian gets the
  redo line, once. It waits, like any fix, until nothing is to be fixed on
  the head, nobody that takes turns is at work and every other hand-off is
  delivered. The librarian redoes its changes and pushes, or reports
  `nothing-to-file` when nothing of its was lost. Its push is reviewed as
  any push of its.
- **The merge is held** from the "both" line until an agent at the after
  step reports again, `pr-updated` or `nothing-to-file` (`mergeHold`,
  [[merge-gates]]).
- **When the files cannot be worked out**: git older than 2.38, a head that
  is not a commit id, the head commit not in the repo after the fetch, the
  command failing, or no conflict found where GitHub shows one. Then the
  worker gets the usual line, and the app's log says why, as does the
  `why` of its `handoff-delivered`.
- **After a restart.** The hand-off's event records which line it was,
  `conflict`: `docs`, `code` or `both`. A "both" still owes the redo, and
  holds the merge, until the librarian reports again, read from the log
  alone in its order (`owedRedo`).

**How each is recorded.** A fix's `handoff-delivered` has the `source`
`app checks-failed <pr> <sha>`, `app conflict <pr> <sha>` or
`app docs-redo <pr> <sha>`, with the head commit that needed it. A conflict
is handed off once per head commit, whoever it went to.

## Decisions

Nothing yet. That the team shares one checkout in turns is decision 12, and
that each role resolves the conflicts in what it wrote decision 39
([[decisions]]).

## Gotchas

- Only a round at the round limit holds fixes back. During a planning round
  the taskmaster began below the limit (#212), a fix is handed off as a
  verdict is, once nobody that takes turns is at work. The planner takes
  turns, but one that sits idle while it asks you in its terminal is at
  rest ([[round-limit]]).
- A conflict is handed off once per head commit to anyone: once its line
  went to the librarian, the worker is not given one for the same head.

## Known debt

Nothing yet.
