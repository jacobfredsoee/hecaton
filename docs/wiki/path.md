---
title: The path
summary: The five roles and the steps an issue goes through, which steps always run and which the taskmaster decides, the path with and without a taskmaster, and the after step, in which the librarian files what the issue taught in the same pull request before the merge: when it starts, its session, its push, the merge's wait, and the rest of the team's life.
updated: 2026-12-23
---

## What it does

An issue goes from Start to the merge through a path of steps in a fixed
order, each taken by a role (decision 26, see [[decisions]] and
[[glossary]]):

```
before (planner) -> build (worker) -> review (reviewer) -> after (librarian) -> merge
```

A taskmaster leads the team and decides which of the optional steps run.
The five roles and the path were decided with Jacob in the roles round, on
2026-12-14 (#193): decisions 25 to 43.

| Role | Step | The job | Changes files | Approval counts |
| --- | --- | --- | --- | --- |
| [[taskmaster]] | `lead` | Reads the issue, decides which steps run, takes the team's questions. | no | no |
| [[planner]] | `before` | Asks you until the issue is clear and writes the answer into the issue. From the agent bar, turns an idea, or a role you describe, into issues. | no: it edits issues | no |
| [[worker]] | `build` | Implements the issue in the project's own style and opens the pull request. | yes | no |
| [[reviewer]] | `review` | Reviews the pull request against the issue and against good practice, and gives a verdict. | no | yes |
| [[librarian]] | `after` | Keeps the wiki, and files what the issue taught. | the wiki and the docs | no |

The worker is the one role every project has (decision 28). The others are
switched on or off per project, and a new project has all five on
([[project-settings]]). A project role (#533) at a step does that step's
job, on the brief of the built-in role there, when the taskmaster picks it
for the issue, and the facts in this table hold for it as for that role
([[lead-pick]], #222).

The last step before the merge is the after step. In a team with a role at
`after`, the librarian, the merge does not end at the approval: the
librarian files what the issue taught in the same pull request first, so
the wiki and the code never disagree on the default branch (decision 37).
Its push goes back to review and is not a round; with nothing to file, the
approval there stands. In any other team nothing changes.

```
... -> approved -> signed off -> filing -> pushed -> in review -> approved -> merged -> cleaned up
                                        -> nothing to file -----------------> merged -> cleaned up
```

In a team led by a taskmaster, the taskmaster decides first whether the
step runs (#219, [[led-teams]]).

## Where the code is

- `resources/roles/`: the five built-in role files, each naming its step
  with the fact `step` ([[role-files]]).
- `src/main/pairs/assignment.ts`: `TEAM_STEPS`, `teamRoles` and
  `startingRoles`, the roles of an issue's team in the order of the path and
  the ones Start starts ([[teams]]); `teamStepRole`, the role a team runs at
  a step, the one the taskmaster picked included ([[lead-pick]]).
- `src/main/pairs/requests.ts`: `decideOne`, which refuses a skip of build
  or review ([[requests]]).
- `src/main/pairs/team.ts`: `decideTeam`, its `after`, which says when the
  after step starts.
- `src/main/pairs/hold.ts`: `mergeHold`, whether the merge still waits for
  it ([[merge-gates]]).
- `src/main/pairs/after.ts`: `afterStepCall`, what a led team does instead
  (#219, [[led-teams]]).
- `src/main/pairs/service.ts`, on `PairService`: `advance` and
  `startStepAgents`, which start it and write `after-step-started`
  ([[team-agent-starts]]).
- `src/main/roles/builtin.ts`: `librarianKickoff` and `librarianValues`.
  `resources/roles/librarian.md`: its brief.
- Tests: `src/main/pairs/assignment.test.ts`, `requests.test.ts`,
  `team.test.ts`, `hold.test.ts` and `service.test.ts`, and
  `e2e/librarian.spec.ts` and `e2e/flow.spec.ts` with the librarian on
  ([[end-to-end-tests]]).

## How it works

**The steps.** A role file names its step with the fact `step`: `lead`,
`before`, `build`, `review` or `after` (#194, [[role-files]]). The app reads
the fact, never a role's name ([[teams]]). A role with no step, which every
role of yours is, starts from the agent bar only ([[roles]]). A project role
has a step, and runs it only when the taskmaster picks it for the issue, in
place of the built-in role there: one role per step ([[lead-pick]], #222).

- **Build** always runs. **Review** runs when the team has a role at it, and
  no request can skip either ([[requests]]). **Before** and **after** are
  optional.
- **With a taskmaster**, a role on at `lead`, Start starts it alone. It
  decides whether the issue is planned first, asks the app to start or skip
  the before step and later the after step, and may send the issue back to
  planning before the merge ([[led-teams]]). Where the project has roles of
  its own, it picks the role that runs each step ([[lead-pick]]).
- **Without one**, Start starts the role at build, and review and after
  follow when the project has them on (decision 27). Nobody judges whether
  the issue is clear, so the before step never runs by itself: you use
  **Clarify** on the issue first ([[teams]]). Questions come to you
  ([[questions]]). Every step runs its built-in role.
- **The routine hand-offs stay with the app** (decision 25): a pull request
  opened, new commits, a verdict, failed checks and a conflict
  ([[hand-offs]]). The worker and the reviewer talk through the pull
  request, and the taskmaster carries no messages.
- **At the round limit** the issue goes back to the before step, a planning
  round with you, and the count starts over; with no role on at `before`,
  the team stops and asks you (decision 33, [[round-limit]]).

**When the after step starts.** As one more agent of the team, once all of
this holds:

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
([[models-and-effort]]), or in a led team the one the taskmaster chose for
it ([[lead-choice]]), with the librarian's brief ([[librarian]]) and
the first prompt:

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
Approved gate needs the approval on the final head. With the reviewer off,
the librarian's push is approved as the worker's is: by your click on
Merge, or by nobody with the Approved gate off ([[approval]]). In a led
team it waits for the taskmaster until the librarian is started, and the
taskmaster's skip ends the wait (#219).

**The rest of the team's life.** Failed checks stay with the agent that
reported the pull request, the worker, also on a head the librarian pushed.
A conflict goes to whoever wrote the files that conflict (#218, decision 39,
[[fixes-and-conflicts]]). No fix is handed to the worker while the librarian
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
