---
title: The lead's choice of model and effort
summary: How the taskmaster chooses the model and effort of the agent at a step with a `choose` request, in a project that lets it and only for what the project leaves at Default, the rules that refuse a choice, where it is kept, and when it counts.
updated: 2026-12-23
---

## What it does

In a project with **The taskmaster picks the model and effort of roles left
at Default** on (`leadChoosesModels`, off by default, [[project-settings]]),
the taskmaster may choose the model, the effort or both of the agent at a
step of its path, with a `choose` request (#432). It may choose only what the
project leaves at Default for the role at that step, and only before that
step's agent first starts. A role whose model or effort the project sets
keeps it. So a small, clear issue, such as most `tech-debt` issues, can run
on less than the strongest model at the highest effort.

This is the one exception to decision 35 ([[decisions]]). With the setting
off, every `choose` is refused and every agent runs on the project's
settings, as before. Where an agent's model and effort come from, the lead's
choice among them, is on [[models-and-effort]]. The command is on
[[request-command]], and the rules every request goes through first are on
[[requests]].

## Where the code is

- `src/cli/request-args.ts`: the `choose` case of `parseRequestArgs`, and
  `checkChoice`, which checks `--model` against `MODEL_NAME` and `--effort`
  against `EFFORT_LEVELS` before the command writes.
- `src/main/pairs/requests.ts`: `decideChoose`, the rules, with `StepChoice`
  and the `choosing` field of `RequestState`; the `choose` case of
  `RequestAnswer`, and of `requestDone`, whose outcome is `chose`.
- `src/main/pairs/service.ts`, on `PairService`: `choosing`, which fills
  `RequestState.choosing` from the project's settings and the role at each
  step, and `keepChoice`, which `carryOutRequest` calls for an accepted
  choice.
- `src/main/pairs/assignment.ts`: `LeadChoice`; `withChoice`, which keeps a
  choice on the role's entry of the team's assignment; `roleAssignment`,
  with its `chosen` parameter; and `startsOn`, pure, the model and effort an
  agent starts on.
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.launch` starts each new
  conversation of a team's agent on `startsOn` ([[agent-start]]).
- `src/main/roles/model.ts`: the `lead` source of `chooseModel` and
  `chooseEffort`.
- `src/main/roles/builtin.ts`: `choosingSentence`, the taskmaster's
  `{{choosing}}` ([[brief-values]]). `resources/roles/taskmaster.md`: its
  step 2 and rules. `resources/skills/leading-an-issue/SKILL.md`: "Models and
  effort" ([[shipped-skills]]).
- `src/shared/models.ts`: `choiceText`, a choice in words.
  `src/main/pairs/describe.ts`: `agentText`, the request on the timeline.
- `src/shared/projects.ts`: `leadChoosesModels` on `ProjectSettings`.
  `src/renderer/src/projects/SettingsDialog.tsx`: its checkbox and
  `LEAD_CHOOSES_HELP`.
- Tests: "decideRequests: choosing a model and effort (#432)" in
  `src/main/pairs/requests.test.ts`; `withChoice` and `startsOn` in
  `assignment.test.ts`; "PairService: the taskmaster's choice of a model and
  effort (#432)" in `service.test.ts`; the #432 cases of
  `src/cli/request-args.test.ts`, `src/main/roles/model.test.ts`,
  `builtin.test.ts`, `describe.test.ts`, `src/main/events/log.test.ts`,
  `src/shared/models.test.ts`, and the settings' `settings.test.ts`,
  `store.test.ts` and `handlers.test.ts`; and end to end, "the taskmaster
  picks the model and effort of the worker left at Default, and the worker
  starts on them (#432)" in `e2e/taskmaster.spec.ts`.

## How it works

**What the taskmaster is told.** Step 2 of its brief ends with
`{{choosing}}`, worked out when its brief is written: with the setting on,
the `choose` command line and that it is used before the request of step 3;
with it off, that the project's settings choose ([[brief-values]]). Its
rules say it never chooses a model or an effort but as step 2 says
([[taskmaster]]). How it judges what to choose, the least that does the job
well, is in its skill, `leading-an-issue`, under "Models and effort"
([[shipped-skills]]).

**The request.**

```sh
<request command> choose --step build --model sonnet --effort high
```

`--step` is `before`, `build`, `review` or `after`, never `lead`, so the
taskmaster's own model and effort are never chosen. It takes `--model`,
`--effort` or both, and the line holds only the parts given
([[request-command]]).

**The rules.** After the first three rules of every request, the token, the
team running and the lead ([[requests]]), `decideChoose` decides a choice.
The first that fails refuses. A choice needs no session list, so it is
decided at once.

| The choice is refused when | Reason |
| --- | --- |
| It names no step, or neither a model nor an effort | A choice names its step and a model, an effort or both. |
| The project's setting is off | This project does not let the Taskmaster choose models and effort. |
| The model is not an alias or a full model name (`MODEL_NAME`) | Not a model: `<model>`. |
| The effort is not a level | Not an effort level: `<effort>`. |
| No role is at the step: the team has no agent there and the project no role on there | This project has no role on at the build step. |
| It chooses a model, and the project sets the role's model | The Worker's model is set in this project. |
| It chooses an effort, and the project sets the role's effort | The Worker's effort is set in this project. |
| The step's agent has a session, or the step was started earlier in the same run | The Worker was already started. A choice counts only before its first start. |

The role at a step is the role of the team's agent there, else the role the
team would add there (`teamStepRole`): the one the taskmaster picked
([[lead-pick]]), else the one the project has on there, such as the planner
of a led team, which has no agent at `before` until that step starts. A role with its model set
and its effort at Default can still get an effort. The command checks the
model and the effort too, so the third and fourth rules catch a line
written by hand.

**Where it is kept.** `keepChoice` reads the record again and puts the
choice on the entry of the role at the step as the record is now, as
`chosen` (`withChoice`, [[team-records]]): its agent's role, else the role
picked there (`pickedFor`). So a choice and a pick work in either order,
also in one run, and `withChoice` keeps the rest of the entry, `picked`
included ([[lead-pick]]). A later choice for the same role replaces
the part it names and keeps the other. A role the assignment does not list
yet, such as the planner of a led team, is added to it, so every agent at
that step in the team runs on the choice, a planner of a second planning
round too. The extra entry changes no team's make-up: the assignment is
read for who is in the team only at Start ([[team-records]]). A role that
is not loaded is refused, "The role `<role>` is not loaded.", and a save
that fails, "Could not keep the choice: `<why>`."

**When it counts: at the agent's first start.** `launch` starts every new
conversation of a team's agent on `startsOn` ([[agent-start]]). For an agent
with no session yet, whose role has a choice, it gives `roleAssignment` with
the choice: the project's setting as it is now, then the choice, then the
role file. So a setting made after the choice wins. `launch` saves that
model and effort on the agent, and its row's model line shows them
([[models-and-effort]]). From then on the agent keeps what it ran on:
Restart, a resume and a bring-back start it on its own model and effort,
also one you changed with **Model and effort**. A question librarian is at
no step and never gets a choice: it runs on the project's model and effort
for its role ([[asking-a-librarian]]).

**What the app writes.** The answer is `request-done` with the `step`, the
outcome `chose`, the `model` and the `effort` chosen, each only when it
was, and no `agent` ([[request-command]]). On the timeline the request
shows as "asked to choose sonnet, high effort for the build step" under the
taskmaster, and the answer as "Done: chose sonnet, high effort for the
Worker." (`choiceText`).

## Decisions

- 2026-12-17 (#432): a project setting, off by default, lets the taskmaster
  choose the model and effort of a role the project leaves at Default.
  Jacob asked for it because the `tech-debt` issues are many and small, and
  running each on the strongest model at the highest effort spends more
  tokens than they need. It changes decision 35 for a project that has it
  on. Ruled out: a limit on which models may be chosen, which stays idea
  #298; choosing for a team without a taskmaster, or for Clarify.
- 2026-12-19 (#432): the lead's choice sits below the project's setting in
  `chooseModel` and `chooseEffort`, so a setting made after a choice wins.
  Ruled out: the agent bar's `agent` source at the top, with which a later
  setting would lose.
- 2026-12-19 (#432): a choice is applied at the agent's first start, by
  `startsOn` in `launch`, not when it is accepted. That is what lets a later
  setting win, and it leaves an agent whose model you changed by hand on its
  own model after a Restart. Ruled out: writing the choice onto the
  record's unstarted agents when it is accepted, which put the same rule in
  two places and missed the planner, which a led team adds only when the
  before step starts.
- 2026-12-19 (#432): a step taken earlier in the same run counts as started
  for a choice, not only an agent with a session. Ruled out: the session
  alone, with which a `choose` after a `start-step` in one batch would be
  accepted and never used.
- 2026-12-19 (#432): the timeline uses the request line and the app's
  `Done:` answer, as for every request, with no new kind of line. The
  issue's wording, "Taskmaster chose sonnet, high effort for the Worker",
  was an example.

## Gotchas

- A choice does not settle the before step: a led team stays "deciding",
  and a silent taskmaster needs you, until its start or skip of the before
  step ([[led-teams]]).
- `{{choosing}}` is worked out when the taskmaster's brief is written, but
  the rules read the setting at each request. Switched on after the
  taskmaster started, its brief still says the settings choose; switched
  off, its brief still offers `choose`, which is then refused.
- The agents of a led team are in its record from Start with the model and
  effort of the assignment then. Until an agent's first start, its record
  holds those, not a choice made since: `startsOn` reads the choice from the
  assignment, not from the agent.

## Known debt

- 2026-12-19 (#490): `choosingSentence` in `src/main/roles/builtin.ts` says
  "the steps after the before step start by themselves", but in a led team
  the after step is the taskmaster's decision. Choosing for it early still
  works.
- 2026-12-19 (#490): switching the setting off does not drop a choice made
  while it was on: `startsOn` in `src/main/pairs/assignment.ts` reads
  `chosen` and not the setting, so the choice still counts at the agent's
  first start. The issue does not cover it, and it is unlikely.
- 2026-12-19 (#490): two copies, under the rule of three. Building
  `{ model?, effort? }` from the parts given is in `checkChoice`
  (`src/cli/request-args.ts`) and `decideChoose`
  (`src/main/pairs/requests.ts`). The join of `choiceText` repeats the one
  in `modelLine` (`src/shared/models.ts`).
