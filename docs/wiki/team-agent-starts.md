---
title: Which start does what
summary: Which method of PairService starts a team's agent when, with which first prompt and who saves it, from Start and Clarify to the steps of the path, Restart and a change of model.
updated: 2026-12-15
---

## What it does

A team's agents start at different moments: the first at Start, the others
when their step comes, a planner when something brings it in, and any agent
again after its session was removed or on another model. Each moment is one
method of `PairService`, and each goes through the parts of a start on
[[agent-start]]: the brief, the session and the save.

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`: `startPair`,
  `startClarify`, `startFromBrief`, `startPlannerSession`, `startBuildStep`,
  `startReviewers`, `startAfterStep`, `restartAgentOnModel`, and
  `addStepAgent`, which adds an agent to the record before a request or a
  planning round starts it. `advance` runs the step starts and tries a
  failed one again.
- `src/main/pairs/assignment.ts`: `startingRoles`, the roles Start starts.
- `src/main/pairs/team.ts`: `decideTeam` says when a step's agents start, as
  its `build` (#211), `start` (review) and `after`.
- `src/main/roles/builtin.ts`: the first prompts: `workerKickoff`,
  `continueKickoff`, `leadKickoff`, `reviewerKickoff`, `librarianKickoff`,
  `clarifyKickoff`, `stepKickoff` (a step a request starts),
  `restartKickoff` and `leadRestartKickoff`.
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
| `startFromBrief` | By the agent's step: Restart of a removed session (with `restartKickoff`, or `leadRestartKickoff` for a lead, #211), a step a lead's request starts (#208, its agent added first by `addStepAgent`), and the agents at build, review and after when their step comes (#283, #211) | `saveAgentSession` |
| `startPlannerSession` | An agent at the before step: from `startFromBrief`, Restart of a Clarify planner (`restartPlanner`), and a planning round (`startPlanning`, #207, its planner added first by `addStepAgent`) | `saveAgentSession` |
| `startBuildStep` | The agents at build of a led team, once its lead has settled the before step (#211): each with `startFromBrief` and `workerKickoff`, or `continueKickoff` when the `started` event says the branch had work | `startFromBrief` |
| `startReviewers` | The agents at review, once the pull request is reported (#198): each with `startFromBrief` and `reviewerKickoff` | `startFromBrief` |
| `startAfterStep` | The agents at after, on an approved, signed-off pull request (#217): each with `startFromBrief` and `librarianKickoff` | `startFromBrief` |
| `restartAgentOnModel` | **Model and effort**: resumes the conversation, writes no brief | `saveAgentSession`, with the model and effort |

`startBuildStep`, `startReviewers` and `startAfterStep` keep only what is
their own: the loop over the step's agents with no session, the kickoff, the
app event (`build-step-started`, `reviewer-started`, `after-step-started`) and
the change notice. A refusal from `startFromBrief` is thrown, so it becomes
the step's `start-failed` attention, and `advance` tries the start again
after a minute, keyed by `<pair> build`, the team's id (review),
`<pair> after` or `<pair> planning`.

Restart of a stopped session attaches to it (`options.resume`) and goes
through none of these: the session keeps the options it had.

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

## Known debt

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
