---
title: The path
summary: The steps an issue goes through, and for now the after step, in which the librarian files what the issue taught in the same pull request before the merge: when it starts, its session, its push, the merge's wait, and the rest of the team's life.
updated: 2026-12-16
---

## What it does

The path is the steps an issue goes through, in a fixed order: before,
build, review, after, merge (decision 26, see [[decisions]] and
[[glossary]]). This page holds the after step for now. The five roles and
the path as a whole are in section 22 of
[`docs/design.md`](../design.md#22-the-roles-round) until #276 moves them.

In a team with a role at `after`, the librarian, the merge does not end at
the approval: the librarian files what the issue taught in the same pull
request first, so the wiki and the code never disagree on the default branch
(decision 37). Its push goes back to review and is not a round; with nothing
to file, the approval there stands. In any other team nothing changes.

```
... -> approved -> signed off -> filing -> pushed -> in review -> approved -> merged -> cleaned up
                                        -> nothing to file -----------------> merged -> cleaned up
```

In a team led by a taskmaster, the taskmaster decides first whether the
step runs (#219, [[led-teams]]).

## Where the code is

- `src/main/pairs/team.ts`: `decideTeam`, its `after`, which says when the
  step starts.
- `src/main/pairs/hold.ts`: `mergeHold`, whether the merge still waits for
  it ([[merge-gates]]).
- `src/main/pairs/after.ts`: `afterStepCall`, what a led team does instead
  (#219, [[led-teams]]).
- `src/main/pairs/service.ts`, on `PairService`: `advance` and
  `startStepAgents`, which start it and write `after-step-started`
  ([[team-agent-starts]]).
- `src/main/roles/builtin.ts`: `librarianKickoff` and `librarianValues`.
  `resources/roles/librarian.md`: its brief.
- Tests: `src/main/pairs/team.test.ts`, `hold.test.ts` and
  `service.test.ts`, and `e2e/librarian.spec.ts` and `e2e/flow.spec.ts`
  with the librarian on ([[end-to-end-tests]]).

## How it works

**When it starts.** As one more agent of the team, once all of this holds:

- the pull request is open, as the gates last read it;
- every agent whose approval counts has approved the head last pushed;
- the agent that reported the pull request has reported `signed-off`
  (#215);
- no check on the head has failed and it has no conflict, so nothing waits
  to be fixed first;
- no agent that takes turns in the team's checkout is at work;
- and the round limit is not reached.

Checks still running do not hold it back. It starts once per pull request:
only while it has no session. In a team where no agent's approval counts,
such as the worker and the librarian with the reviewer off, the sign-off is
enough. In a led team this is when the taskmaster is asked instead, and the
app starts the librarian itself only when the taskmaster does not decide
([[led-teams]]).

**Its session** starts in the project's base folder like the team's
others, on the model and effort the project gives the role
([[models-and-effort]]), with the librarian's brief
([`docs/design.md`](../design.md#13-roles), section 13) and the first
prompt:

```
File what issue <key> taught. Pull request #12 is approved and signed off. Your brief has the steps.
```

It says "is signed off" when no agent's approval counts. The start is
written to the log as `after-step-started`, with the agent and the pull
request, and the agents pane lists the librarian as the team's last agent,
in the order of the path. When the taskmaster's request starts it (#219),
the same first prompt comes through the request (`stepKickoff`), and the
log has the app's `request-done` instead of `after-step-started`
([[team-agent-starts]]).

**Its push** is reported with `pr-updated`, as the worker's is, and handed
to the agents at review: "The librarian pushed new commits to PR #12.
Review the new head." ([[hand-offs]]). It is not a round: a push counts
nothing toward `maxRounds`. A verdict on its head goes to the librarian
(#216), and one that requests changes counts as a round like any other, so
the librarian and the reviewer cannot go round for ever. With the reviewer
off, nobody is handed its push. When it finds nothing to change, it reports
`nothing-to-file` and the head does not move.

**The merge waits** from Start until it has reported its push or
`nothing-to-file` ([[merge-gates]]). Then the gates decide as always: the
Approved gate needs the approval on the final head. In a led team it waits
for the taskmaster until the librarian is started, and the taskmaster's skip
ends the wait (#219).

**The rest of the team's life.** Failed checks stay with the agent that
reported the pull request, the worker, also on a head the librarian pushed.
A conflict goes to whoever wrote the files that conflict (#218, decision 39;
"Conflicts" in [`docs/design.md`](../design.md#11-pair-lifecycle), section
11, until #270 moves it). No fix is handed to the worker while the librarian
is at work: the team shares one checkout, in turns. A librarian that reports
`needs-you` or `failed`, or whose session stopped or is gone, is handled as
any agent of the team ([[questions]], [[agent-session-state]]), with
Restart, and the merge waits meanwhile. After the merge its session is
stopped with the others ([[reconciler]]).

**Out of it:** the step running again after a later push by the worker,
other than the redo after a conflict in code and in docs (#218). To merge
without it, switch the role off before Start, let the taskmaster of a led
team skip it (#219), or merge on GitHub.

## Decisions

Nothing yet.

## Gotchas

- Only the sign-off of the agent that reported the pull request starts the
  step. A reviewer's sign-off is not waited for.
- With Approved off, the step still waits for the reviewer's approval, and
  the merge with it ([[merge-gates]], Gotchas).
- Whether a team has the after step is settled at Start: switching the
  librarian on or off changes only the teams started afterwards
  ([[teams]]).

## Known debt

Nothing yet.
