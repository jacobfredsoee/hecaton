---
title: Hand-offs
summary: Step 3 of the reconciler: which hand-off is due when, who gets it and with which fixed line, which ask their agent to act, how a verdict finds the agent that pushed, how `decideTeam` delivers each one once, and what happens when one waits on a stopped, gone or busy session.
updated: 2026-12-22
---

## What it does

A hand-off is a fixed line the app types into an idle session to tell its
agent to act ([[glossary]], decision 19, see [[decisions]]): a push to
review, a verdict to read, a pull request that cannot merge, a turn that
broke off before its agent reported, and, to a taskmaster, the lines that
wake it. `decideTeam` decides which are due, from the team's log, its
sessions and the pull request's head as the merge gates last read it, in
step 3 of each run ([[reconciler]]). Each is typed
once, only into an idle session, and recorded. How a line is typed is on
[[typing-into-sessions]]. One that waits on a session that stays busy, such
as an agent that left a background task running, needs you after ten
minutes ([[busy-hand-offs]]).

## Where the code is

- `src/main/pairs/team.ts`: `decideTeam`, its `Handoff`s, `deliver` and
  `busy`; `pushedBy`, who a verdict goes to; `conflictHandoff`; `atRest`;
  `CHECK_FIX_LIMIT`.
- `src/main/roles/builtin.ts`: the lines, `handoffLine`, `plannedLine`,
  `failedLine`, `questionLine`, `afterStepLine`, `fixLine`, `sentBackLine`,
  `answerLine` and `continueLine`.
- `src/main/pairs/interrupted.ts`: `decideContinue`, the continue line, and
  `owedReport`, which hand-offs ask their agent to act (#518).
- `src/main/pairs/busy.ts`: `decideBusyHandoff`, a hand-off that waits on a
  busy session (#517).
- `src/main/pairs/after.ts`: `afterStepSource`. `src/main/pairs/requests.ts`:
  `broughtBack`. `src/main/pairs/messages.ts`: `savedAnswer`.
- `src/main/pairs/service.ts`, on `PairService`: `advance`, which types each
  delivery with `typeWhenIdle` and writes `handoff-delivered`; `typed`,
  the hand-offs typed in this run of the app; and `busyHandoff`, which times
  a hand-off that waits on a busy session.
- Tests: `src/main/pairs/team.test.ts`, `src/main/roles/builtin.test.ts`,
  and `e2e/review.spec.ts`, `e2e/recover.spec.ts` and
  `e2e/taskmaster.spec.ts` ([[end-to-end-tests]]).

## How it works

**Which hand-off, to whom, with which line.** A line is worded from the role
of the agent whose report it passes on, never from its name, and carries
nothing that agent wrote.

| When | To | Line |
| --- | --- | --- |
| An agent reported `pr-updated` | Each agent at review started at or before the push | `The worker pushed new commits to PR #12. Review the new head.` |
| An agent at review reported `verdict` | The agent that pushed the head it reviewed (#216) | `The reviewer posted a verdict on PR #12. Read it and continue.` |
| The planner reported `planned`, ending a round at the round limit (#207) | The agent that reported the pull request | `The planner updated issue <key>. Read it again, then the latest review on PR #12, and continue.` |
| The planner reported `planned`, ending a round the taskmaster began below the limit (#212) | Each agent at build started at or before the round began, and each agent whose question was sent to planning in it (#213) | `The planner updated issue <key>. Read it again, and continue.` |
| In a led team, another agent reported `failed` (#212) | The taskmaster, once per report | `The worker failed. Run the status command and decide what to do.` |
| In a led team, another agent's question went to the taskmaster (#213) | The taskmaster, once per question | `The worker has a question. Run the status command and decide.` |
| In a led team, the after step is due (#219) | The taskmaster, once per pull request | `PR #12 is approved and signed off. Run the status command and decide whether the librarian runs.` |
| Every check that counts on the head finished and one failed or was cancelled, with the Checks gate on (#88, #197) | The agent that reported the pull request | `Checks failed on PR #12. Read them and fix.` |
| GitHub shows a conflict with the default branch (#88) | The agent that reported the pull request, or once an agent at after has pushed, whoever wrote the files (#218) | `PR #12 conflicts with main. Update your branch and push.` |
| A request of the taskmaster brought an agent back (#208) | That agent | The sent-back line ([[typing-into-sessions]]) |
| An answer to an agent's question was saved (#209), or a question librarian's answer to the taskmaster (#220) | The agent that asked | The answer line ([[typing-into-sessions]]) |
| An agent at build, review or after has sat idle five minutes owing a report (#518) | That agent, once per report or hand-off it follows | `Your turn ended before you reported. Continue where you left off. Your brief has the steps.` ([[interrupted-agents]]) |

The after step's line says "is signed off" when no agent's approval counts,
and names the role at after. A conflict once an agent at after has pushed
has three lines of its own, and the librarian may get a fourth, the redo
([[fixes-and-conflicts]]). A `signed-off` report (#215) is no hand-off: it
types nothing, and is what the after step waits for ([[path]]).

**Each asks its agent to act, but one.** Every hand-off asks the agent it
goes to to act and then report, except one that passes on a verdict that
approves: after an approval, a worker or a librarian rightly stops with no
report. So an agent at build, review or after that got any other hand-off,
and has not reported since, owes a report, and is told to continue once it
has sat idle the wait (#518, [[interrupted-agents]]).

**Who a verdict goes to (#216).** An agent pushes a head when it reports
`pr-opened` or `pr-updated` with that head's commit. The verdict goes to the
agent whose push report names its commit, which may be the first 7 or more
characters; if two reported it, the later report decides, and if none names
it, the agent that pushed last before the verdict gets it. This is worked
out from the log alone, so a pair, where only the worker pushes, runs the
same across a restart.

**Fixes.** A hand-off to fix the head, failed checks or a conflict, is due
once per head commit, once every agent at review has given its verdict on
the head last pushed and no agent that takes turns in the team's checkout
is at work. When, to whom, the checks limit and the lines of a conflict are
on [[fixes-and-conflicts]].

**How `decideTeam` delivers them.**

- Only accepted reports count: a rejected line hands nothing off.
- Each delivery writes `handoff-delivered` with the hand-off's `source` and
  the agent it went to (`to`). The `source` is the report it passes on,
  `<agent> <type> <time>`; for a fix, `app checks-failed <pr> <sha>`,
  `app conflict <pr> <sha>` or `app docs-redo <pr> <sha>` (#218); for an
  agent brought back or answered, the request, `<agent> request <time>`;
  for the after step's line, `app after-step <pr>`; and for the continue
  line, `app continue <agent> <time>`, the time of the report or hand-off it
  follows (#518). A hand-off with that record is never delivered again,
  also after a restart. A conflict is handed off once per head commit,
  whoever it went to.
- A pull request hand-off goes only to agents at review started at or
  before the push. One started after it reviews the new head anyway.
- Each session gets at most one hand-off per run, the first due in the
  order of the log, then the fixes, the redo, the after step's line and,
  last, the continue line.
- At the round limit, no push, verdict, fix or continue line is handed off
  until a planning round is over ([[round-limit]]).
- A hand-off due to a stopped session shows "A hand-off is waiting, but the
  worker session is stopped. Restart it to deliver the hand-off.", and to a
  gone one "... is gone, so it cannot be delivered.". Both need you. The
  after step's line is not handed off to a taskmaster that cannot act: the
  librarian runs instead ([[led-teams]]).
- A hand-off due to a busy session waits, and `decideTeam` names its agent
  in `busy`. Once it has waited ten minutes on a session busy on every run,
  with a report after which its agent rests as the latest, the team needs
  you with `session-busy` (#517, [[busy-hand-offs]]). A session on a
  permission prompt is not busy: it needs you through the team's phase.

## Decisions

Nothing yet. Hand-offs as fixed lines are decision 19, and an answer as a
message file decision 31 ([[decisions]]).

## Gotchas

- Name a new hand-off by a `source` no other hand-off uses: the record of
  its delivery is keyed by `source` and `to`, and a question's wait starts
  on a line found by its `source` ([[question-wait]]).
- A new hand-off counts as asking its agent to act: `owedReport` reads every
  `handoff-delivered` to an agent that way, but one that passes on an
  approving verdict. One after which its agent may rightly stop with no
  report must be skipped there too, or the agent is told to continue.
- Each session gets one hand-off per run, so with two due to one agent
  the second is typed in a later run, once the first is delivered and only
  if it is still due.

## Known debt

Nothing yet.
