---
title: Led teams
summary: How a team led by a taskmaster runs: Start with the taskmaster alone, the before decision with the roles it picks and the build step, the line that wakes it when an agent fails, going back to planning, a silent taskmaster, its decision about the after step, and what happens when it fails or stops.
updated: 2026-12-23
---

## What it does

In a project with a role at `lead` on, the taskmaster ([[taskmaster]]),
Start begins with it alone (decision 27, see [[decisions]], #211). It
decides whether the issue is planned first (decision 34) and makes one
request: skip the before step, or start it. The agents at build wait until
that is settled. From there the path runs as in any team ([[reconciler]]).
The taskmaster carries no messages (decision 25): it is woken only when
another agent of its team fails or has a question, which goes to it first
(#213, decision 30, [[questions]], [[question-wait]]), when the after step
is due, and when a librarian it asked has answered.

```
(queued) -> start -> deciding -> implementing -> ...
                     deciding -> planning -> implementing -> ...
```

## Where the code is

- `src/main/pairs/lead.ts`: `nextBeforeStep` and `beforeStep`, where the
  before step stands; `decideSilentLead`, `silentSince` and
  `SILENT_AFTER_MS`; `latestLine`, the one reader of an agent's latest
  accepted line (#401), which `decideSilentLead`, `afterStepCall` and
  `teamQuestions` read for the lead.
- `src/main/pairs/team.ts`: `decideTeam`, its `build`, the lines to the
  lead and its `after` in a led team.
- `src/main/pairs/after.ts`: `afterStepCall`, `afterStepSkipped` and
  `afterStepSource`.
- `src/main/pairs/describe.ts`: `describePair`, which walks the log with
  the same `nextBeforeStep`.
- `src/main/pairs/service.ts`, on `PairService`: `startPair`, which starts
  only the lead; `advance`, which starts the build step and sets the
  silent lead's attention.
- `src/main/roles/builtin.ts`: `failedLine` and `afterStepLine`.
- Tests: `src/main/pairs/lead.test.ts`, `team.test.ts`, `describe.test.ts`
  and `service.test.ts`, and `e2e/taskmaster.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**Start** runs its checks, the queue and "Teams at once" as for any team
([[queue]]), and prepares the checkout and branch, so the checkout is held
while the issue is planned. It starts only the taskmaster, whose session is
on [[taskmaster]]. The other agents are in the team's record from Start,
with no session ([[team-records]]).

**The before decision.** The taskmaster makes one request
([[requests]]). A skip settles the before step. A start brings the planner
into the team as a request starts any step, with Clarify's first prompt,
and it asks you in its terminal as for Clarify ([[teams]]); its `planned`
settles the step. In a project with no role on at `before` the start is
refused, and the taskmaster asks you with `needs-you`; a skip still works.
`nextBeforeStep` reads where it stands from the log: `deciding` until the
app has carried out the taskmaster's request, `planning` while the planner
it started or brought back plans, and `settled` after. A request that
starts the build step settles it too, and a refused request changes
nothing. `decideTeam` and `describePair` both walk the log with it, so the
strip ("deciding", then "planning") and the start of the worker agree.

**The roles it picks (#222).** In a project with roles of its own, the
taskmaster picks, with the same step 2, which role runs each step of the
issue: the built-in role there or a project role at that step, before that
step's agent first starts. Its picks come before its request about the
before step, and settle nothing: the team stays "deciding" until that
request is carried out. A picked role takes the place of the role at the
step in the team's record, so the build step starts the picked role's
agent, such as `game-dev-1`, in place of the worker ([[lead-pick]]).

**The build step.** Once the before step is settled, `decideTeam` gives
`build`: the agents at build with no session, and whether the issue's
branch had work at Start, which the `started` event records as `continued`
(#64). `advance` starts each with its brief and the worker's first prompt,
`continueKickoff` when the branch had work, and writes `build-step-started`.
A start that fails says "Could not start the build step: `<why>`. Trying
again in a minute." and is tried again after a minute
([[team-agent-starts]]).

**Woken when an agent fails (#212).** When another agent of the team
reports `failed`, the taskmaster is handed one line, worded from that
agent's role and holding nothing of its reason: "The worker failed. Run the
status command and decide what to do." It is a hand-off ([[hand-offs]]):
typed once per `failed` report, only into an idle taskmaster, and while its
session is stopped the team shows "A hand-off is waiting". Its own failure,
and a rejected report, wake nobody. You are notified of the failure as
before.

**Back to planning, later on (#212).** The taskmaster may ask to start the
before step again at any time before the merge, with the same request. The
app starts the planner, or brings it back, and its answer begins a planning
round ([[round-limit]]). With no role on at `before` the request is
refused, and the taskmaster asks you with `needs-you`.

**A silent taskmaster (#212).** The decision at the start is the one place
a led team waits for its taskmaster until you act (decision 25). When its
session is idle, it was started at least five minutes ago
(`SILENT_AFTER_MS`), and the before step is still `deciding`, the team needs
you with the attention `lead-silent`: "The taskmaster has not decided
whether #12 is planned first. Ask it in its terminal, or stop the team."
`decideSilentLead` decides, and `advance` sets it only when nothing else
about the team needs you. It goes away when the app carries out a request
of the taskmaster's about the before step, when its latest report is
`needs-you` or `failed`, which need you already, or when the team is
stopped. A taskmaster at work, on a permission prompt, stopped or gone is
not silent ([[agent-session-state]]). Nothing is typed into it: you decide
what to say.

**The after step (#219, decision 25).** In a team with a role at `after`
on, the taskmaster decides whether it runs. When the step is due
([[path]]), the app starts no librarian, and `afterStepCall` says what to
do:

- `ask`: type the taskmaster one line, worded from the role at after and
  holding nothing of the sign-offs: "PR #12 is approved and signed off. Run
  the status command and decide whether the librarian runs." ("is signed
  off" when no agent's approval counts). It is a hand-off keyed
  `app after-step <pr>`, typed once per pull request, which the timeline
  shows as "After step put to taskmaster-1". You are not notified.
- `waiting`: the merge waits, for Merge and for auto-merge, and the strip
  says "Waiting for the taskmaster." That hold stands from Start until an
  agent at after is started ([[merge-gates]]).
- `skipped`: its request skipped the step, a `request-done` with step
  `after` and outcome `skipped`, read from the log each time
  (`afterStepSkipped`). The hold lets go, and the gates decide as always.
  Its request to start the step brings the librarian in with the after
  step's first prompt ([[path]]).
- `undecided`: the librarian runs all the same. At once when the
  taskmaster's session is stopped, never started or gone past the grace, or
  its latest report is `failed`, before or after the line; the line is then
  not handed off, so no "A hand-off is waiting" shows. And when it sits idle
  five minutes after the line with no accepted request (`silentSince`). Its
  `after-step-started` names the taskmaster's role as `undecided`, so the
  timeline says "The taskmaster did not decide. The librarian runs."

`decideTeam` acts on `afterStepCall`, and `mergeHold` reads the same skip,
so the two never disagree. Both find the taskmaster and the librarian by
their steps, never by a name.

**It is woken for nothing else** (decision 25). Besides these lines it gets
only the one about the answer of a librarian it asked (#220,
[[asking-a-librarian]]); the app delivers the routine hand-offs. It works in
the base folder and changes no files, so it takes no turns in the team's
checkout: a taskmaster at work holds back no fix, no after step and no docs
redo.

**When it fails or stops,** it needs you as any agent of a team, with
Restart ([[taskmaster]] has its first prompt then). Until the before step is
settled, a failed or gone taskmaster holds the team, and so does its own
question to you. After that the team never waits for it: its badge still
shows it, hand-offs, gates and the merge go on ([[agent-session-state]],
[[question-holds]], #507), and the after step runs without its decision.
Stop, and the clean-up after a merge, stop it with the rest of the team.

## Decisions

- 2026-12-18 (#401): `latestLine(events, agentId)` in `lead.ts` takes any
  agent id, so it is a plain fact about the log, and returns the log's own
  line type (without the token), not `AgentEventLine`. The rule "the lead
  cannot act" stays written twice (`afterStepCall`, `teamQuestions`), and
  `openQuestion` in `requests.ts` stays apart: it leaves requests out, so
  it answers another question. Ruled out: sharing the cannot-act rule, two
  copies being fine.
- 2026-12-15 (#211): a team led by the taskmaster gets its checkout at
  Start, as any team, so the checkout is held while the issue is planned.
  The issue chose this as the default, and Jacob may change it. Ruled out,
  for now: preparing the checkout when the worker starts.
- 2026-12-15 (#211): the strip says "deciding" until the taskmaster's
  request is carried out, then "planning" while the planner it brought in
  plans, as for Clarify and the round limit: the issue said "then what it
  says today", and that is "planning" while a planner works. Ruled out:
  "deciding" until the planner is done, since the decision has been made
  by then.
- 2026-12-15 (#212): when another agent fails, you are notified as before
  and the taskmaster is woken too. Jacob may change it so that a failure
  goes to the taskmaster first, as a question does in #213. Ruled out, for
  now: the failure going to the taskmaster alone.
- 2026-12-15 (#212): a silent taskmaster needs you five minutes from its
  session's start, only while the before step is deciding, and nothing is
  typed into it. A refused request does not end the silence, since it still
  has to decide. The wait reuses the service's `stuckAfterMs`, so
  `HECATON_E2E_STUCK_MS` shortens it. Ruled out: a test variable of its own.
- 2026-12-15 (#212): a failed worker during a planning round still shows the
  team as `failed`, which ranks above `planning`, and needs you, as the
  issue said to leave it.
- 2026-12-16 (#219): one pure `afterStepCall` says `ask`, `waiting`,
  `skipped` or `undecided`, and `mergeHold` reads the same skip, read from
  the log each time as the before step's is. Ruled out: keeping it in the
  team's record, which the issue left open.
- 2026-12-16 (#219): a taskmaster stopped, gone or failed lets the librarian
  run at once, and is not handed the line. Ruled out: the line waiting for a
  Restart, which would hold the issue up (decision 25).
- 2026-12-16 (#219): the wait after the line is #212's five minutes through
  `silentSince`, counted only while the taskmaster is idle, and only an
  accepted request ends it, as #212 and #213 do. This follows the issue's
  rule over its summary, "five minutes at the most". Ruled out: a wait of
  its own.
- 2026-12-16 (#219): the line is worded from the role at `after`, "signed
  off" alone when no approval counts. Ruled out: "librarian" written into
  it, since the decisions read a role's step, never its name.

## Gotchas

- The five minutes after the after step's line are not shortened by
  `HECATON_E2E_STUCK_MS`: `decideTeam` gives `afterStepCall` no wait, so it
  takes `SILENT_AFTER_MS`.
- A taskmaster at work or on a permission prompt is never silent, so each
  of its waits can run past the five minutes ([[agent-session-state]]).

## Known debt

Nothing yet. Its debt is on [[agent-session-state]] and [[team-agent-starts]].
