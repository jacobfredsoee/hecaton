---
title: Which start does what
summary: Which method of PairService, and which of TeamAgentStarts, starts a team's agent when, with which first prompt and who saves it, from Start and Clarify to the steps of the path, a question librarian, Restart and a change of model; that a step's start reads the team's record again first; how a failed start is tried again; and which rules read when an agent was started.
updated: 2026-12-29
---

## What it does

A team's agents start at different moments: the first at Start, the others
when their step comes, a planner when something brings it in, a question
librarian when the taskmaster asks one (#220), and any agent again after its
session was removed or on another model. `PairService` decides
when each moment comes. How the agent then starts is `TeamAgentStarts` (#408),
and each moment goes through the parts of a start on [[agent-start]]: the
brief, the session and the save.

## Where the code is

- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`: `fromBrief`,
  `planner`, `questionLibrarian` and `resumeOnModel`, which start the agent
  ([[agent-start]]).
- `src/main/pairs/service.ts`, on `PairService`: `startPair`,
  `startClarify`, `startStepAgents`, `restartAgentOnModel`, and
  `addStepAgent` and `askLibrarian`, which add an agent to the record before a request or a
  planning round starts it. `advance` runs the step starts with
  `startStepAgents`, and a planning round with `startPlanning`, each through
  `retryStart`, which tries a failed start again after `START_RETRY_MS`.
- `src/main/pairs/assignment.ts`: `startingRoles`, the roles Start starts.
- `src/main/pairs/team.ts`: `decideTeam` says when a step's agents start, as
  its `build` (#211), `start` (review) and `after`. In a led team its
  `after` follows `afterStepCall` in `src/main/pairs/after.ts` (#219).
- `src/main/roles/builtin.ts`: the first prompts: `workerKickoff`,
  `continueKickoff`, `leadKickoff`, `reviewerKickoff`, `librarianKickoff`,
  `clarifyKickoff`, `stepKickoff` (a step a request starts),
  `questionKickoff` (a question librarian, #220), `restartKickoff` and
  `leadRestartKickoff`.
- Tests: `src/main/pairs/service.test.ts` and `src/main/pairs/team.test.ts`.
  Each retried start has a test of a failed start in `service.test.ts`, "says
  so when the <agent> cannot be started, and tries again after a minute": the
  worker (build), reviewer, librarian (after) and planner.
  [[pair-service-tests]] says how such a test makes a start fail.

## How it works

**Start.** `startPair` prepares the checkout and branch, then starts each
agent with `fromBrief` (#408), for a record it makes from its own `issue`,
`repo`, `slot` and `branch` ([[team-brief-values]]). Which roles it
starts is `startingRoles` in `src/main/pairs/assignment.ts`, by step: the
role at lead when the project has one on, with `leadValues` and
`leadKickoff` (#211), else the roles at build, with `workerValues` and
`workerKickoff`, or `continueKickoff` when the issue's branch had work
(#64). It has no `TeamState` to pass, so it passes an `AgentTeam` of its own
(`agentTeam` works one out from a `TeamState` for the other callers), and it
saves the record again after each agent with its own `save`.

**Every start** writes the brief and starts a new conversation, except
restart on another model, which writes no brief and resumes the
conversation the agent holds, if it holds one ([[restart-on-model]]). The
methods in the table are those of `TeamAgentStarts` except `startPair`,
`startClarify`, `startStepAgents` and `restartAgentOnModel`, which are
`PairService`'s.

| Method | When | Saved by |
| --- | --- | --- |
| `startPair` | Start: the role at lead when the project has one on (#211), else the roles at build, with `fromBrief` | `launch` (#408) |
| `startClarify` | Clarify: a planner alone on its issue (#206), with `planner` | `launch` (#408) |
| `fromBrief` | By the agent's step: Restart of a removed session (with `restartKickoff`, or `leadRestartKickoff` for a lead, #211), a step a lead's request starts (#208, its agent added first by `addStepAgent`), the after step among them (#219), and the agents at build, review and after when their step comes (#283, #211) | `launch` (#366) |
| `planner` | An agent at the before step: from `fromBrief`, Restart of a Clarify planner (called from `restartAgent`), and a planning round (`startPlanning`, #207, its planner added first by `addStepAgent`) | `launch` |
| `startStepAgents` | A step's agents with no session, when `advance` comes to the step (#318), each with `fromBrief`: at build of a led team, once its lead has settled the before step (#211), with `workerKickoff`, or `continueKickoff` when the `started` event says the branch had work; at review, once the pull request is reported (#198), with `reviewerKickoff`; at after, on an approved, signed-off pull request (#217), with `librarianKickoff`, in a led team only when the lead did not decide (#219) | `fromBrief` |
| `questionLibrarian` | A question librarian, at no step (#220, [[asking-a-librarian]]): for the taskmaster's `ask-librarian` request, its agent added first by `askLibrarian`, and Restart of a removed one ([[question-librarian]]). Its own brief, `questionBrief`, and `questionKickoff`, which names the question's file | `launch` |
| `restartAgentOnModel` | **Model and effort**: resumes the conversation `conversationToResume` names, or with none starts without `--resume` and with no kickoff (#573), writes no brief, through `resumeOnModel` | `saveSession`, with the model and effort |

**A step's start (#318).** `advance` works out the step's kickoff once, for
all its agents, and calls `startStepAgents` with the agents, the pull request
(none at build), the kickoff and the app event as data: its type
(`build-step-started`, `reviewer-started`, `after-step-started`) and the
fields that are the same for every agent. For each agent with no session,
`startStepAgents` calls `fromBrief`, writes the event with the agent's
id, and its `role` next to `undecided` (#219), and sends the change notice.
It skips an agent that is gone or already has a session, and a team with no
branch or slot. A role that is not loaded, or a refusal from
`fromBrief`, is thrown.

**The record read again.** `startStepAgents` reads each agent's record from
the store before its start, and `carryOutRequest` and `startPlanning` read
it before theirs (`store.get(record.id) ?? record`). So a start sees what
was saved earlier in the same run, such as a choice of the taskmaster's
kept in the assignment (#432), and `launch` starts the agent on it
([[lead-choice]], [[agent-start]]).

**A failed start is tried again after a minute.** `advance` runs each step's
start, and a planning round's, through `retryStart`, keyed by `<pair> build`,
the team's id (review), `<pair> after` or `<pair> planning`. A start that
throws becomes the team's `start-failed` attention, "Could not start the
<what>: <why>. Trying again in a minute.", and `startFailedAt` keeps when, by
its key. Until `START_RETRY_MS`, a minute, has passed, `retryStart` does not
try again and the team keeps the attention it has. A start that goes through
forgets the failure and clears the attention. The review's start also forgets
the pull request read from GitHub (`pullRequests`), so the next run asks
again. A planning round whose planner has a session is a line to type, not a
start, and goes ahead at once, also within the minute after a failed start:
`advance` deletes the `<pair> planning` key before it calls `retryStart`.

**The librarian in a led team (#219).** Two starts can bring it in. The
taskmaster's request starts it through `carryOutRequest` and
`fromBrief`, with `stepKickoff`, which gives the after step
`librarianKickoff`, so its first prompt is the same; the log then has a
`request-done` and no `after-step-started`. When the taskmaster does not
decide, `decideTeam` gives `after` with `undecided`, the lead's role, and
`startStepAgents` writes `after-step-started` with `undecided` and the
started agent's `role`, which the timeline shows as "The taskmaster did not
decide. The librarian runs." What decides between them is on [[led-teams]].

Restart of a stopped session attaches to it (`options.resume`) and goes
through none of these: the session keeps the options it had. `restartAgent`
starts a removed question librarian again with `questionLibrarian`,
before it looks at the team's checkout, since the librarian works in the
base folder. A planner alone on its issue it starts again with
`planner` and `clarifyRestartKickoff`, and any other agent with
`fromBrief`. All three ways end in the private `restarted`, which
appends the `restarted` event, sends the change notice and answers
`started`: what a restart records is in that one place (#383).

**An agent's `startedAt`.** Every start in the table sets the agent's
`startedAt` in its record to now: `resumeOnModel` once the session has
started, and the others through `launch` ([[agent-start]]), Start's and
Clarify's (#408) and the Restart of a removed session included, which takes
it before the session starts, after the brief is written (#366). Restart of a stopped session
keeps it. An agent of an older record with a session and no `startedAt`
counts from the record's `createdAt` (`agentFacts`). These rules read it:

- the grace of an unlisted session, `pastGrace` ([[agent-session-state]]);
- the reviewer's `pr-updated` hand-off in `decideTeam`: only an agent at
  review started at or before the push is told, since one started after it
  reviews the new head anyway;
- the line after a planning round the taskmaster began (#212), in
  `decideTeam`: only the agents at build started at or before the round
  began are told to read the issue again;
- `decideSilentLead` (#212), which counts a silent lead from its start
  ([[agent-session-state]]);
- a question librarian's wait (#220), counted from its start
  ([[question-wait]]).

## Decisions

- 2026-12-15 (#283): the agents at review and after start with
  `fromBrief` (then `startFromBrief` in `PairService`), so a new value in a
  team agent's brief, or a change to the
  reviewer's or the librarian's values, is one change. It takes no flags: it
  already picks the values by the role's step. The step start,
  `startStepAgents` since #318, takes the `TeamState`, and `fromBrief`
  reads the review identity from the team (`state.review`, through
  `agentTeam` since #408) instead of asking `reviewIdentity` again. Ruled out:
  `fromBrief` taking the identity as a parameter, which would have
  changed its two other callers, Restart and a lead's request.
- 2026-12-15 (#283): the step starts throw a refusal from `fromBrief`,
  so it shows as the step's `start-failed` attention and is tried again.
  `startStepAgents` keeps its own guard that skips a team with no branch or
  slot, so that case stays a quiet skip. Ruled out: dropping the refusal
  unseen.
- 2026-12-15 (#211): the `started` event records `continued` when the
  issue's branch had work at Start (#64), and `decideTeam` hands it on in its
  `build` decision, from which `advance` picks `continueKickoff`, so the
  worker of a led team, started later, still carries on from that work.
  Ruled out: asking the branch again when the build step starts, since Start
  has made the branch by then.
- 2026-12-16 (#318): a step's agents start in one loop, `startStepAgents`,
  and every retried start in `advance` goes through one `retryStart`, so a
  new step, or a change to how a failed start is retried or what it says, is
  one change. The kickoff and the event are passed as data, so there is no
  branch per step. The planning round's line to type going ahead at once
  stays in `advance`. Ruled out: the three loops (`startBuildStep`,
  `startReviewers`, `startAfterStep`) and four retry blocks that had to
  change together, or kept as one-call wrappers; a "no wait" parameter on
  `retryStart`, which would have changed the signature the issue gave; and a
  function that builds the event's fields from the agent.

## Gotchas

- `fromBrief` asks the sign-off with the agents of the record it is
  given, so `startStepAgents` passes the record as it is in the store now
  (`current`), not the one the run began with.
- `startFailedAt` is kept in memory only, so after the app restarts a start
  that failed is tried at once.
- A change of model and a Restart of a removed session count as a new start
  for the rules that read `startedAt`: to them the agent was not at work
  before. See Known debt.

## Known debt

- 2026-12-16 (#328): a skip does not run `decideTeam` again in the same run
  of `advance` (`answerRequests` in `src/main/pairs/service.ts` counts only a
  start as a change). When a run starts while a stale session list shows the
  taskmaster idle past its five minutes, and answers its skip of the after
  step in that same run, `advance` still starts the librarian at the after
  step after the skip. Harmless, since the hold then waits for the
  librarian, but the timeline shows both. Rare.
- 2026-12-15 (#321): a worker whose model is changed during a planning round
  the taskmaster began gets a new `startedAt` (`resumeOnModel`), so it
  is not told to read the issue again when the planner is done. An agent at
  review whose model is changed after a push is not told of that push
  either.
- 2026-12-15 (#321): when the round limit was already reached as the
  taskmaster's request began a planning round, the planner starts with the
  request's first prompt (`stepKickoff`, Clarify's), not the round-limit one
  that names the change requests. The line to the worker when it is done is
  right.
- 2026-12-15 (#319): `stepKickoff` in `src/main/roles/builtin.ts` gives the
  build step `workerKickoff` even when the issue's branch had work. Only a
  lead's request to start the build step would reach it, and the
  taskmaster's brief never makes one; `advance` gives `continueKickoff`
  there, from the `build` decision.
- 2026-12-16 (#340): `startStepAgents` in `src/main/pairs/service.ts` checks
  `branch` and `slot` on the record the run began with, which `advance`
  already checked at its top, then hands `current`, read again from the
  store, to `fromBrief`, which checks them again. Both are the same team
  within one serialized run, so they cannot disagree today. There is one
  copy of the check now, where there were three (#308). Taste.
- 2026-12-16 (#340): `advance` makes the planning round's line to type go
  ahead at once by deleting the `<pair> planning` key of `startFailedAt`
  before it calls `retryStart`: a change to the failures `retryStart` keeps,
  made outside it. It behaves as before and keeps the signature #318 gave.
  Taste.
- 2026-12-16 (#340): `advance` works out each step's kickoff, and the after
  step's `approved`, on every run, also while a start waits out its minute.
  They are pure and cheap, so it costs nothing that matters.
- 2026-12-18 (#481): `startClarify` in `src/main/pairs/service.ts` still
  makes a `structuredClone` of `record.agents`, but nothing mutates the agent
  any more, so the clone is not needed.
