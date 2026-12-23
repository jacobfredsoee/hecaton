---
title: A team agent's brief values
summary: Where the values of a team agent's brief are built from the team's record, the context every brief shares, each step's values and the planner's, and the report and request command lines built from the agent's report identity.
updated: 2026-12-23
---

## What it does

Before a team's agent starts, the values of its brief are built from the
team's record and handed to `writeAgentBrief` ([[agent-start]]). Those of an
agent at build, lead, review or after are built in one method,
`TeamAgentStarts.fromBrief` (#283), Start's included (#408). A planner's are
built in `planner`, which Clarify calls too, and a question librarian's in
`questionLibrarian`. All three are in `src/main/pairs/agent-start.ts`.

Every brief of a team's agent gives its report command line, and some its
request command line. Both are built in one place, `commandLines` (#366),
from the agent's report identity ([[glossary]]).

What each value is, and which roles are given it, is on [[brief-values]].
Which method starts an agent when is on [[team-agent-starts]].

## Where the code is

- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`:
  - `fromBrief(projectId, project, record, agent, roleFile, store, team, pr, kickoff)`
    builds the brief's values from the team's record by the agent's step,
    then writes the brief and ends with `launch` ([[agent-start]]). `team`
    is an `AgentTeam` (`planning`, `lead`, `reviewed`, `review`), which
    `agentTeam(state)` works out from a `TeamState`, so Start, which has
    none yet, can call it too.
  - `planner(projectId, project, record, agent, roleFile, store, kickoff)`
    builds a planner's values from the record, then does the same.
  - `commandLines(projectId, pairId, agent)` returns `{ report, request }`,
    the agent's two command lines.
- `src/main/events/command.ts`: `reportCommandLine` and
  `requestCommandLine`, which `commandLines` calls ([[building-agent-commands]]).
- `src/main/roles/builtin.ts`: `workerValues`, `plannerValues`,
  `reviewerValues`, `librarianValues` and `leadValues`, the values of each
  step.
- Tests: `src/main/pairs/service.test.ts`, its checks of each brief's
  command lines and allowed tools among them, and the snapshots of the
  built-in briefs in `src/main/roles/__snapshots__/builtin.test.ts.snap`.

## How it works

**The values from the team's record.** `fromBrief` builds the context
every team agent's brief shares from the team's record: the issue, the repo,
the checkout, the branch, the report line, the messages folder, the rounds
and `planning`. Then it adds the values of the agent's step:

- at review, `reviewerValues` with the pull request and how to post the
  verdict, from `state.review` ([[approval]]);
- at after, `librarianValues` with the pull request, whether a role at review
  reviews its push, the event log, the wiki folder in the checkout, and
  `{{answers}}` (#219), which `answersSentence` words from the shared
  context's `lead` and `messages`: where the answers to the team's
  questions are, and in a led team that a question asked of a librarian
  (#220) is a file of its own, with its answer in a later file;
- at lead, `leadValues` (#211): the issue, its repo, the report and
  request (#208) command lines, the team's messages folder, where a
  librarian's answer to it is saved (#220), `{{choosing}}` from the
  project's `leadChoosesModels`, which `fromBrief` passes as `chooses`
  (#432), and `{{picking}}` from the project's roles and switches, which
  `fromBrief` passes as `picks`, worked out by `pickable` (#222,
  [[brief-values]], [[lead-pick]]). It has no checkout, branch or
  rounds: it works in the base folder and reads where the issue stands with
  `{{status}}`, from the team's own values;
- at build, `workerValues`, with whether a role at review reviews.

An agent at the before step goes to `planner` instead, which
builds the planner's values from the record itself: its brief is for an
issue and it reads the repo's own folder (#207). Clarify (`startClarify`),
a planning round (`startPlanning`) and Restart of a Clarify planner
(`restartAgent`) call `planner` directly. `fromBrief` refuses a team with no
checkout, and a step at review or after with no pull request.

**The command lines.** An agent has one report identity for the report and
the request commands: its team's event log (`paths.eventLog`), its id, its
role and its token. `commandLines` builds both lines from it, with
`reportCommandLine` and `requestCommandLine`, and every brief of a team's
agent takes its `{{report}}` and `{{request}}` from it: those of
`fromBrief`, `planner` and `questionLibrarian`. It always builds both, though a brief uses the
request line only for a role at the lead step (#208) and a question
librarian (#220).

## Decisions

- 2026-12-15 (#211): the role that leads the issue has values of its own,
  `leadValues`, not the worker's with `{{request}}` added: it has no
  checkout or branch of its own to work in, and reads where the issue stands
  with the status command. Its first prompt, and the one after its session
  was removed, are its own too, since `restartKickoff` speaks of the branch
  and the pull request.
- 2026-12-17 (#366): an agent's report and request command lines are built
  in one method, `commandLines`, from its one report identity, so the
  identity is read in one place. Ruled out: the five copies of the identity
  it replaced, in `startPair`, `startClarify`, `startQuestionLibrarian`,
  `startFromBrief` and `startPlannerSession` (now `fromBrief`, `planner`
  and `questionLibrarian` of `TeamAgentStarts`, #408), which had to change
  together.
- 2026-12-17 (#366): `commandLines` builds both lines for every agent, also
  one whose brief uses only the report line. They are pure string builders,
  so it costs nothing and keeps one return shape. Ruled out: a method per
  line, or a flag for which to build.

## Gotchas

- `planning` in the brief is `AgentTeam.planning`: `state.beforeStepOn`
  through `agentTeam`, and `clarifyRole(roles, rolesOn) !== null` from
  Start. They mean the same: `teamState` works out `beforeStepOn` that way.
- `service.ts` spells an agent of a team's record
  `PairRecord['agents'][number]`, and `agent-start.ts` gives that type its
  own name, `AgentRecord`. It is the same type `src/main/pairs/record.ts`
  exports ([[agent-start]], Known debt).

## Known debt

- 2026-12-17 (#429): `startPair` in `src/main/pairs/service.ts` (for the
  `started` event) and `fromBrief` in `src/main/pairs/agent-start.ts` (for the
  `log` of `librarianValues`, from which its `{{questionsCommand}}` is built)
  still work out the team's event log path themselves (`paths.eventLog`), and
  `commandLines` works it out again. It is a pure path function, so they
  cannot drift apart. Taste.
