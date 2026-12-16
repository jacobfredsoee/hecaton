---
title: Which start does what
summary: Which method of PairService starts a team's agent when, with which first prompt and who saves it, from Start and Clarify to the steps of the path, a question librarian, Restart and a change of model, and which rules read when an agent was started.
updated: 2026-12-16
---

## What it does

A team's agents start at different moments: the first at Start, the others
when their step comes, a planner when something brings it in, a question
librarian when the taskmaster asks one (#220), and any agent again after its
session was removed or on another model. Each moment is one
method of `PairService`, and each goes through the parts of a start on
[[agent-start]]: the brief, the session and the save.

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`: `startPair`,
  `startClarify`, `startFromBrief`, `startPlannerSession`, `startBuildStep`,
  `startReviewers`, `startAfterStep`, `startQuestionLibrarian`,
  `restartAgentOnModel`, and `addStepAgent` and `askLibrarian`, which add an
  agent to the record before a request or a planning round starts it. `advance` runs the step starts and tries a
  failed one again.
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

## How it works

**Start.** `startPair` prepares the checkout and branch, and builds the
context of the brief ([[agent-start]]) for the agents it starts in a new
team from its own `issue`, `repo`, `slot` and `branch`. Which roles it
starts is `startingRoles` in `src/main/pairs/assignment.ts`, by step: the
role at lead when the project has one on, with `leadValues` and
`leadKickoff` (#211), else the roles at build, with `workerValues` and
`workerKickoff`, or `continueKickoff` when the issue's branch had work
(#64). It has no `TeamState` to pass to
`startFromBrief`, and it saves the sessions with its own `save`.

**Every start** writes the brief and starts a new conversation, except
restart on another model.

| Method | When | Saved by |
| --- | --- | --- |
| `startPair` | Start: the role at lead when the project has one on (#211), else the roles at build | its own `save` |
| `startClarify` | Clarify: a planner alone on its issue (#206) | its own `save` |
| `startFromBrief` | By the agent's step: Restart of a removed session (with `restartKickoff`, or `leadRestartKickoff` for a lead, #211), a step a lead's request starts (#208, its agent added first by `addStepAgent`), the after step among them (#219), and the agents at build, review and after when their step comes (#283, #211) | `saveAgentSession` |
| `startPlannerSession` | An agent at the before step: from `startFromBrief`, Restart of a Clarify planner (`restartPlanner`), and a planning round (`startPlanning`, #207, its planner added first by `addStepAgent`) | `saveAgentSession` |
| `startBuildStep` | The agents at build of a led team, once its lead has settled the before step (#211): each with `startFromBrief` and `workerKickoff`, or `continueKickoff` when the `started` event says the branch had work | `startFromBrief` |
| `startReviewers` | The agents at review, once the pull request is reported (#198): each with `startFromBrief` and `reviewerKickoff` | `startFromBrief` |
| `startAfterStep` | The agents at after, on an approved, signed-off pull request (#217): each with `startFromBrief` and `librarianKickoff`. In a led team only when the lead did not decide (#219) | `startFromBrief` |
| `startQuestionLibrarian` | A question librarian, at no step (#220, [[asking-a-librarian]]): for the taskmaster's `ask-librarian` request, its agent added first by `askLibrarian`, and Restart of a removed one. Its own brief, `questionBrief`, and `questionKickoff`, which names the question's file | `saveAgentSession` |
| `restartAgentOnModel` | **Model and effort**: resumes the conversation, writes no brief | `saveAgentSession`, with the model and effort |

`startBuildStep`, `startReviewers` and `startAfterStep` keep only what is
their own: the loop over the step's agents with no session, the kickoff, the
app event (`build-step-started`, `reviewer-started`, `after-step-started`) and
the change notice. A refusal from `startFromBrief` is thrown, so it becomes
the step's `start-failed` attention, and `advance` tries the start again
after a minute, keyed by `<pair> build`, the team's id (review),
`<pair> after` or `<pair> planning`.

**The librarian in a led team (#219).** Two starts can bring it in. The
taskmaster's request starts it through `carryOutRequest` and
`startFromBrief`, with `stepKickoff`, which gives the after step
`librarianKickoff`, so its first prompt is the same; the log then has a
`request-done` and no `after-step-started`. When the taskmaster does not
decide, `decideTeam` gives `after` with `undecided`, the lead's role, and
`startAfterStep` writes `after-step-started` with `undecided` and the
started agent's `role`, which the timeline shows as "The taskmaster did not
decide. The librarian runs." What decides between them is design section 11,
"Built for teams".

Restart of a stopped session attaches to it (`options.resume`) and goes
through none of these: the session keeps the options it had. `restartAgent`
starts a removed question librarian again with `startQuestionLibrarian`,
before it looks at the team's checkout, since the librarian works in the
base folder.

**An agent's `startedAt`.** Every start in the table sets the agent's
`startedAt` in its record to now: `startPair` and `startClarify` themselves,
the others through `saveAgentSession`, `restartAgentOnModel` and the Restart
of a removed session included. Restart of a stopped session keeps it. An
agent of an older record with a session and no `startedAt` counts from the
record's `createdAt` (`agentFacts`). These rules read it:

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
  `startFromBrief`, so a new value in a team agent's brief, or a change to the
  reviewer's or the librarian's values, is one change. It takes no flags: it
  already picks the values by the role's step. `startReviewers` takes the
  `TeamState`, and `startFromBrief` reads the review identity from
  `state.review` instead of asking `reviewIdentity` again. Ruled out:
  `startFromBrief` taking the identity as a parameter, which would have
  changed its two other callers, Restart and a lead's request.
- 2026-12-15 (#283): the step starts throw a refusal from `startFromBrief`,
  so it shows as the step's `start-failed` attention and is tried again. They
  keep their own guard that skips a team with no branch or slot, so that case
  stays a quiet skip. Ruled out: dropping the refusal unseen.
- 2026-12-15 (#211): the `started` event records `continued` when the
  issue's branch had work at Start (#64), and `decideTeam` hands it to
  `startBuildStep`, so the worker of a led team, started later, still carries
  on from that work. Ruled out: asking the branch again when the build step
  starts, since Start has made the branch by then.

## Gotchas

- `startFromBrief` asks the sign-off with the agents of the record it is
  given, so the step starts pass the record as it is in the store now
  (`current`), not the one their run began with.
- A change of model and a Restart of a removed session count as a new start
  for the rules that read `startedAt`: to them the agent was not at work
  before. See Known debt.

## Known debt

- 2026-12-16 (#328): a skip does not run `decideTeam` again in the same run
  of `advance` (`answerRequests` in `src/main/pairs/service.ts` counts only a
  start as a change). When a run starts while a stale session list shows the
  taskmaster idle past its five minutes, and answers its skip of the after
  step in that same run, `startAfterStep` still starts the librarian after
  the skip. Harmless, since the hold then waits for the librarian, but the
  timeline shows both. Rare.
- 2026-12-15 (#321): a worker whose model is changed during a planning round
  the taskmaster began gets a new `startedAt` (`restartAgentOnModel`), so it
  is not told to read the issue again when the planner is done. An agent at
  review whose model is changed after a push is not told of that push
  either.
- 2026-12-15 (#321): when the round limit was already reached as the
  taskmaster's request began a planning round, the planner starts with the
  request's first prompt (`stepKickoff`, Clarify's), not the round-limit one
  that names the change requests. The line to the worker when it is done is
  right.
- 2026-12-15 (#319): `startBuildStep` in `src/main/pairs/service.ts` is a
  third copy of the loop of `startReviewers` and `startAfterStep`, and its
  retry block in `advance` a fourth, next to those of review, after and the
  planning round. Filed as #318, labelled `tech-debt`.
- 2026-12-15 (#319): `stepKickoff` in `src/main/roles/builtin.ts` gives the
  build step `workerKickoff` even when the issue's branch had work. Only a
  lead's request to start the build step would reach it, and the
  taskmaster's brief never makes one; the `build` decision gives
  `continueKickoff` there.
- 2026-12-15 (#308): `startReviewers` and `startAfterStep` in
  `src/main/pairs/service.ts` check `branch` and `slot` on the record their
  run began with, then hand `current`, read again from the store, to
  `startFromBrief`, which checks them again. Both are the same team within
  one serialized run, so they cannot disagree today. Taste.
