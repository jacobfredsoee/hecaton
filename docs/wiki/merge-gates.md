---
title: Merge gates
summary: The gates a pull request must pass before the app merges it, how and how often their inputs are read, what each gate switch leaves out, and how the after step, or in a led team the taskmaster's decision about it, holds the merge.
updated: 2026-12-16
---

## What it does

The app merges a team's pull request only when every merge gate the project
has on is open, for the Merge button and for auto-merge alike ([[merging]]).
There are four gates, Approved, Checks, Blockers and Main healthy, and with
Checks off, Conflicts stands in its place. Each project has a switch per gate,
all on by default (#197, decision 29, see [[decisions]]; the switches are in
[[project-settings]]). A gate that is off is left out: it is not in the strip's
list of gates, not named after "Not ready:" next to Merge, not waited for in a
badge, not looked at by auto-merge, and never the gate a team is stuck on. A
gate that is on cannot be bypassed in the app: to override one, merge on
GitHub.

Next to the gates, a team with a role at the after step, the librarian, holds
the merge until that role has reported (#217). In a team led by a taskmaster
it holds first for the taskmaster, which decides whether the librarian runs,
and its skip lets the merge go on (#219). The hold is not a gate.

## Where the code is

- `src/main/pairs/gates.ts`: `computeGates(input)`, pure, gives each gate the
  project has on, open or closed, with a one-line reason. `GatesInput` is
  what it takes; one function per gate; `NO_CHECKS_WAIT_MS`, the five
  minutes; `YOUR_CLICK` ([[approval]]).
- `src/main/pairs/hold.ts`: `mergeHold(agents, events)`, pure, and
  `owedRedo`, the redo owed after a conflict in code and in docs.
  `src/main/pairs/after.ts`: `afterStepSkipped(events)`, whether the app
  carried out a skip of the after step, which `mergeHold` reads (#219).
- `src/main/pairs/service.ts`: step 5 of the reconciler, `updateGates`, with
  `gateInputs` and `gatherGates`, which reads what the gates need and works
  them out; `pipeline()`, the default branch's latest run, kept per repo;
  `GATES_RECHECK_MS` and `PIPELINE_RECHECK_MS`.
- `src/main/forge/gh.ts`: `getPullRequest`, `getChecks`, `listReviews` and
  `getDefaultBranchPipeline`.
- `src/shared/pairs.ts`: `GateName`, `Gate`, `MergeHold` and `MergeView`, what
  the strip gets. `src/shared/projects.ts`: `GateSwitches` and `ALL_GATES_ON`.
- `src/renderer/src/agents/PairStrip.tsx`: `MergeGates`, the gates, the
  pull request's checks and conflicts, and the Merge button.
- Tests: `src/main/pairs/gates.test.ts` and `hold.test.ts`, and
  `e2e/gates.spec.ts`, `e2e/gate-switches.spec.ts` and `e2e/merge.spec.ts`.
  The taskmaster's hold and skip: `e2e/taskmaster.spec.ts`.

## How it works

| Gate | Open when |
| --- | --- |
| Approved | The approval rule holds on the current head commit ([[approval]]): every agent whose approval counts approved it, or with a review account, the account did. Or nobody in the team gives approvals, and your click on Merge is the approval. |
| Checks | The pull request is open and not a draft, every required check on the head commit passed, and GitHub has worked out that it has no conflicts. |
| Conflicts | In place of Checks when the project has Checks off: the pull request is open, not a draft, and GitHub has worked out that it has no conflicts. "No conflicts with <default branch>." |
| Blockers | Every "Blocked by" issue is closed ([[blocked-by]]). |
| Main healthy | The default branch's latest run is not failed and not still running. |

A closed gate disables the Merge button and names itself next to it. A gate
that something already under way will settle, such as checks still running,
is marked in progress, which gives it longer before the team counts as stuck
(design section 11).

**Checks.** When the repo reports no required checks, every check on the head
commit counts instead, so its CI still has to pass. A skipped check counts as
passed, a cancelled one as failed. Checks is closed while GitHub has not
worked out whether there are conflicts. When no check at all has reported on
the head commit, it counts as running ("No checks have reported on the head
commit yet. Waiting until 14:05.") until the app has known that head commit
for five minutes, then as passed ("No checks ran on the head commit, so there
is nothing to wait for."), so a repo with no CI can still be merged. The five
minutes count from when the app first saw the head commit, not from the
commit's own date, and start again after the app restarts. A check that
appears in that time counts as usual.

**Blockers.** A blocker that cannot be read counts as open. If the issue is not
in the issue list, for example because the project hides one of its labels,
its blockers are not known and the gate is closed. The gate is in progress
while a running team works on every open blocker.

**Main healthy** reads the newest run of any workflow on the default branch.
One that is not completed is running; a completed one failed unless it ended
in success, skipped or neutral. The gate is open when the branch has no runs
at all, and closed when the run cannot be read. While the run failed or is
running, the gate links it when its address is a page on
`https://github.com/`.

**Gathering the inputs.** Step 5 of the reconciler (design section 11) gathers
the inputs and calls `computeGates`; the strip shows the pull request's checks
and conflicts, and each gate with its reason. The pull request, its checks and
the review account's reviews are read from GitHub, and only what a gate that
is on needs. The blockers come from the issue list as last fetched. The inputs
are gathered again at once when what the app knows changes, as `gateInputs`
sees it: an agent reported something, the issue's blockers changed, the gate
switches did, or the merge hold did (#219), such as when the app carried out
a skip of the after step, which is an app event and not a report.
Otherwise every 20 seconds, on the reconciler's 10-second timer. The default
branch's run is read at most every 30 seconds per repo, except for a merge,
which reads everything again ([[merging]]).

**A gate switched off (#197):**

- **Approved off:** nothing has to approve. A reviewer the project has on
  still reviews, and its hand-offs and rounds go on as before, but the gate
  does not wait for its verdict, and a change request does not stop a merge.
  With auto-merge on, the pull request merges as soon as the other gates are
  open, so a worker-only project merges by itself on green checks. With a
  librarian on, the merge still waits for the reviewer's approval: see
  Gotchas.
- **Checks off:** the checks are not read, for the merge or for the strip, so
  there is no five-minute wait, and the worker is not told to fix a failed
  check (design section 11). What only GitHub decides still stops a merge: a
  conflict, GitHub still working out whether there is one, a draft, and a
  pull request that is not open. So Conflicts stands in place of Checks, and
  a conflict is still handed to whoever wrote the conflicting files.
- **Blockers off:** open "Blocked by" issues do not stop the merge. How a
  blocked issue starts does not change: Start anyway and Start when unblocked
  stay ([[blocked-by]]).
- **Main healthy off:** the default branch's latest run is not read for the
  merge. The "main failed" mark on the repo's issues stays ([[merging]]).
- **They apply also to teams that are running.** The reconciler reads the
  switches from the project's settings on every run, and a changed switch is
  a changed input, so the gates are gathered again on the next run, within
  10 seconds. A merge always works them out again from the settings as they
  are when it runs.
- A conflict stops a merge whatever the switches say, because GitHub refuses
  it: Checks or Conflicts is always there.

**The after step holds the merge (#217).** In a team with a role at `after`,
the merge waits for each agent at that step from Start until it has reported
its push (`pr-updated`) or `nothing-to-file`. It waits again from a conflict in
code and in docs handed to the worker until an agent at the after step
reports again (#218, design section 11). The pure `mergeHold` decides, from
the team's agents and its log, and the strip gets it with the gates as `hold`.

**In a team led by a taskmaster (#219)**, an agent at the lead step, the
taskmaster decides whether the after step runs (design section 11, "Built for
teams"). From Start until an agent at `after` has a session, the hold waits
for the taskmaster, by its role: "Waiting for the taskmaster.". Then:

- a skip the app carried out (`request-done` with step `after` and outcome
  `skipped`, read by `afterStepSkipped`) lets the hold go, and the gates
  decide as always;
- a start, by the taskmaster's request or because it did not decide within
  its five minutes, makes the hold wait for the librarian as above.

What holds in either case:

- It is not a gate: it has no switch, is not in the strip's list of gates and
  is never the Approved gate's business.
- It stands next to the gates: the Merge button is disabled with "Waiting for
  the librarian." (or "Waiting for the taskmaster.") next to it, auto-merge
  holds back with the same reason, and the badges wait for that role, such
  as "approved, waiting for librarian" (design section 16).
- Merge refuses with "Not ready to merge." and the hold's reason, such as
  "Waiting for the librarian.", once every gate is open; while one is
  closed, it names that gate first.
- Once it has reported, the gates decide as always: after its push the
  Approved gate needs an approval of the new head.
- To merge without it, switch the role off before Start, let the taskmaster
  of a led team skip it, or merge on GitHub.

## Decisions

- 2026-12-12 (#20, #62): a head commit on which no check at all has reported
  counts as running for five minutes from when the app first saw it, then as
  passed, so a repo with no CI can be merged from the app without auto-merge
  racing a run GitHub has not registered yet. After a restart the five
  minutes start again, the safe direction. Decided by Jacob. Ruled out:
  counting from the commit's own date, since an old commit pushed now must
  still wait for its CI to register.
- 2026-12-16 (#219): in a led team the hold says "Waiting for the
  taskmaster." from Start until an agent at `after` has a session, not only
  once the line asking the taskmaster is typed. This keeps `mergeHold` pure
  on the team's agents and log. Ruled out: tying it to the typed line, since
  a `handoff-delivered` does not gather the gates again, so the strip would
  lag by up to 20 seconds.
- 2026-12-16 (#219): the hold is one of the inputs of `gateInputs`, so a skip
  of the after step, an app event and not a report, gathers the gates again
  at once and Merge is not left disabled for up to 20 seconds. Ruled out:
  reading the team's state again after a skip in `answerRequests`, which
  would not see the app's own `request-done` line in the same run (design
  section 11, "How steps 2 to 4 run").

## Gotchas

- With Approved off and a librarian on, the merge still waits for the
  reviewer's approval: the after step starts only once every agent whose
  approval counts has approved the head last pushed, and the hold waits for
  it from Start.
- During the five-minute wait for checks, the Checks reason is the wait, even
  when the pull request has a conflict.
- The Conflicts reason names the repo's default branch, but GitHub works out
  conflicts against the pull request's base branch.
- The hold reads each agent's step from the role library on every run. If the
  librarian's role file is removed or becomes invalid while a team runs, the
  hold lifts.
- Saving a gate switch does not run the reconciler itself. The change is
  picked up by the next run, at most 10 seconds later.

## Known debt

- 2026-12-15 (#294): with Approved off and a librarian on, a change request
  from the reviewer still stops the merge (Gotchas), against what Approved
  off promises here and in the settings dialog ([[project-settings]]).
  Whether that is meant is Jacob's call, so it is not filed.
