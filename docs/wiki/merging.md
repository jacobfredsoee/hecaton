---
title: Merging
summary: How the app merges a team's pull request, from the Merge button or by auto-merge, what it records, and what follows a merge: clean-up with the repo's own folder fast-forwarded, the watch on the default branch and the red mark, and the issue list fetched again.
updated: 2027-01-01
---

## What it does

The app merges a team's pull request once every merge gate the project has on
is open and the after step does not hold it ([[merge-gates]]). It merges when
you press **Merge** in the team's strip, or by itself when the team's
Auto-merge switch is on (decision 10, changed by decision 29, see
[[decisions]]). Both take the same path: the gates are worked out again from
fresh reads, and the merge is pinned to the head commit they were worked out
for. After a merge the app cleans the team up, watches the default branch's
pipeline, and fetches the issue list again. There is no way in the app to
bypass a gate that is on: to override one, merge on GitHub.

## Where the code is

- `src/main/forge/gh.ts`: `GhCliForge.merge`, the `gh pr merge` call. The
  interface is `Forge.merge` in `src/main/forge/forge.ts`.
- `src/main/pairs/service.ts`:
  - `merge()`, the button's request, carried out by the reconciler's next run;
    `mergePair()`, the one merge path, for the button and auto-merge;
    `mergeView()`, what the strip shows.
  - `autoMerge()`, step 6 of the reconciler, and `AUTO_MERGE_RETRY_MS`;
    `setAutoMerge()`, the switch.
  - `cleanUp()`, step 7 ([[reconciler]]); `watchDefaultBranches()` and
    `WATCH_AFTER_MERGE_MS`; `redRepos()`, the repos marked red.
- `src/main/pairs/automerge.ts`: `decideAutoMerge`, pure, and `NO_AUTO_MERGE`.
- `src/main/pairs/cleanup.ts`: `decideCleanup`, the clean-up's steps.
- `src/shared/issues.ts`: `STILL_OPEN_AFTER_MERGE_MS`, and the row's
  `mainFailed`. `src/main/forge/issue-list.ts` sets both on the rows.
- `src/main/forge/refresh-policy.ts`: `issueRefreshDue`, when a project's
  issue list is fetched on the reconciler's timer.
- `src/main/index.ts`: fetches the issue list on `onMerged` and
  `onRepoHealth`, and runs the reconciler every 10 seconds.
- `src/renderer/src/agents/PairStrip.tsx`: the Merge button and the
  Auto-merge switch. `src/renderer/src/issues/IssuesPane.tsx`: the red notice,
  "main failed" and the still-open line.
- IPC: `pairs.merge` and `pairs.setAutoMerge`.
- Tests: the merge and after-merge tests of `src/main/pairs/service.test.ts`,
  `automerge.test.ts`, `cleanup.test.ts`, `src/main/forge/gh.test.ts` and
  `refresh-policy.test.ts`, and `e2e/merge.spec.ts`, `e2e/cleanup.spec.ts`,
  `e2e/gate-switches.spec.ts` and `e2e/flow.spec.ts`, whose auto path is
  held back by a blocker and merges with no click once it closes
  ([[end-to-end-specs]]).

## How it works

**The merge** is
`gh pr merge <n> -R <owner/name> --<method> --delete-branch --match-head-commit <sha>`,
with the project's merge method ([[project-settings]]). `--match-head-commit`
makes GitHub refuse if the head moved after the gates were worked out, and a
head that is not 7 to 40 hex characters is refused before `gh` runs. It runs
outside any checkout, so `--delete-branch` deletes only the branch on GitHub
and never switches or deletes the app's local branches ([[checkout-slots]]).

Before it, `mergePair` works the gates out again from fresh reads of the pull
request, its checks, the reviews and the default branch's run, with the
project's settings as they are, not from what was gathered before. It merges
nothing if a gate is closed ("Not ready to merge. Checks: ..."), or if the
after step holds the merge. A merge writes a `merged` event with the pull
request, the head commit, the method and `via` (`button` or `auto`), and the
team's status becomes `merged`. If GitHub refuses, for example because the
head moved, the team stays as it was, with "GitHub did not merge PR #N: ..."
and why.

**The Merge button** is in the strip once the team has reported a pull
request. It is disabled while any gate the project has on is closed, with
"Not ready:" and the closed gates' names next to it, while the after step
holds the merge, with its reason, and while the team is not running. It says
"Merging" while a merge from the button or from auto-merge runs (#89). A
merged team stays in view, with its sessions, and its strip says "PR #N is
merged." Once it is cleaned up it is listed under Done in the agents pane.
A draft pull request keeps the Checks gate, or Conflicts, closed.

**After a merge** the reconciler's next run cleans the team up (step 7,
[[reconciler]]): it stops the team's sessions and keeps them, releases its slot,
writes `cleaned` and marks the team done. Releasing a worktree slot also
fast-forwards the repo's own folder to the merged default branch when it
safely can, and `cleaned` says whether it did (#578,
[[repo-folder-after-merge]]). Then:

- **The default branch is watched** for an hour after a merge, and for as long
  as the repo is red. If its latest run fails, the repo is marked red: a
  notice for the repo, "the default branch failed after a merge. Nothing more
  merges in this repo until a later run passes.", and "main failed" on each of
  its issues. A later run that passes clears it. A failed run is one that
  ended in anything but success, skipped or neutral. The Main healthy gate of
  every team in the repo reads the same latest run ([[merge-gates]]).
- **The issue list is fetched again** right after a merge (#117), once the
  team is cleaned up, and when the repo turns red or clears. A project in the
  background with a running or queued team has its list fetched once a
  minute, so its Blockers gate and auto-merge do not wait until you open it
  ([[issue-list-fetch]]).
- **An issue still open five minutes after its pull request was merged** is
  flagged on its row: "Its pull request was merged, but the issue is still
  open." GitHub closes the issue that "Closes #N" names a little after the
  merge, so a team waiting for that issue as a blocker waits the same five
  minutes ([[blocked-by]]). The time counts from when GitHub merged.

**Auto-merge.** Each running team has an Auto-merge switch in the strip. It
starts from the project's "Auto-merge by default" setting, and you can turn it
on or off while the team runs. `decideAutoMerge` (step 6) merges a team with
the switch on only when it is running, every gate it has on is open, the
after step does not hold it (#217), and nothing about it needs you: no
reconciler alert, no phase that holds it, and no question that holds it
("An agent has an open question.", [[question-holds]]). `HOLDING` in
`src/main/pairs/automerge.ts` names those phases of `describePair`, each
with the reason the strip gives: "needs you", "permission prompt", "session
gone", "failed", "round limit" and "planning" (a planning round, #207). The
same list is `needsYouPhase`. A failed or gone taskmaster sets no phase once
its team is past the before step, so it holds nothing then (#211,
[[agent-session-state]]), and neither does its own question to you (#507):
its decision about the after step (#219) is then its only hold on the merge.
A failed or stopped team is never merged. The
merge takes the same path as the button, and the `merged` event records
`via: "auto"`. Turning the switch on while every gate is open merges in the
run it starts. If the merge does not go through, the strip says
"Auto-merge did not go through, and tries again in a minute:" and why, and
auto-merge tries again a minute later.

A team that clarifies an issue never merges: it has no switch, and a request
to turn it on is refused with "A team that clarifies an issue never merges."

**When your click is the approval** ([[approval]], #197) the app never merges
the team, also when its record says auto-merge is on: `decideAutoMerge` holds
it back, and an automatic merge checks again with the settings as they are.
In the strip, "No auto-merge: your click on Merge is the approval." stands in
place of the Auto-merge switch, and a request to turn it on is refused with
that reason. The settings do not offer "Auto-merge by default" then
([[project-settings]]).

## Decisions

Nothing yet.

## Gotchas

- A pull request merged on GitHub is not seen as a merge: only the app's own
  merge marks a team `merged`. The team stays running, its Checks or
  Conflicts gate says "PR #N is merged.", and it is not cleaned up until you
  stop it. Nor does it update the repo's own folder
  ([[repo-folder-after-merge]]).
- The red mark is kept in memory only. After a restart it comes back only for
  a repo with a merge in the last hour whose latest run still fails.
- The red mark and its notice do not read the Main healthy switch. With that
  gate off, the notice still says nothing more merges, though merges go on.
- Clean-up waits for the reconciler's next run after the merge. Until then the
  merged team keeps its place among the teams at once.
- A team started while your click was the approval keeps the project's
  auto-merge default in its record. If the Approved gate is switched off
  later, `whoApproves` says `nobody`, and the team merges by itself.
- The "tries again in a minute" line goes away the next time the gates are
  gathered, about 20 seconds later, though the minute still runs.

## Known debt

- 2026-12-15 (#294): the red notice in `IssuesPane`
  (`src/renderer/src/issues/IssuesPane.tsx`) says "Nothing more merges in
  this repo" also when the Main healthy gate is off and merges go on
  (Gotchas). App text, so #266 left it.
- 2026-12-15 (#294): `src/shared/ipc.ts` has two doc comments in a row
  above `pairs.setAutoMerge`. The first, a one-liner that names this page, is
  an old one that the second replaces.
