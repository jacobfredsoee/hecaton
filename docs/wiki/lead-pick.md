---
title: The lead's pick of a role
summary: How the taskmaster picks the role that runs a step of an issue, the built-in role there or a project role at that step, a role pack the project loaded included, with a `pick` request before that step's agent first starts; what its brief lists, the rules that refuse a pick, how it takes the place of the role at the step, and how it holds across Restart, a choice and a planning round.
updated: 2027-01-01
---

## What it does

A project can have project roles, each a variant of the built-in role at its
step ([[role-files]], #533), its own and the role packs it loaded, role
files from anywhere on this Mac (#600, [[role-packs]]). A pack is one of the
project's roles in `rolesOf`, so what its brief lists, the rules and the
pick treat it as a project role of its own, and a pack that cannot run is
not listed and its pick is refused. In a led team, the taskmaster decides
per issue which role runs each step of its path: the built-in role there,
or one of its variants, such as a Game dev in place of the worker on a
gameplay issue (#222). It asks with a `pick` request, before that step's
agent first starts. One role runs each step, so a team never has two roles
at one step.

A picked role runs on the brief of the built-in role at its step, with its
own skills after that role's, and does all that role does: it reports,
pushes, is handed verdicts, fixes and conflicts, signs off, and its approval
counts when that role's does. The app reads its step, never its name
([[teams]]).

With no pick, the built-in role runs, as before. In a team with no
taskmaster, every step runs its built-in role, and project roles start from
the agent bar only ([[roles]]). The command is on [[request-command]], and
the rules every request goes through first are on [[requests]].

## Where the code is

- `src/cli/request-args.ts`: the `pick` case of `parseRequestArgs`, with the
  flag `--name`, which only `pick` takes.
- `src/main/pairs/requests.ts`: `decidePick`, the rules, with `Picking`,
  `PickRole` and the `picking` field of `RequestState`; the `pick` case of
  `RequestAnswer`, and of `requestDone`, whose outcome is `picked`.
- `src/main/pairs/service.ts`, on `PairService`: `answerRequests`, which
  fills `picking`; `keepPick`, which `carryOutRequest` calls for an accepted
  pick; `stepOf`, a role's step in the project; `addStepAgent`, which adds
  the picked role at a step; and `keepChoice`, which gives a choice to the
  role at the step as the record is now.
- `src/main/pairs/assignment.ts`: `pickable`, what the brief lists;
  `withPick`, the assignment with the pick; `pickedFor`, the role picked at a
  step; `teamStepRole`, the role a team adds at a step; and `inPath`, which
  keeps a project role out of the rules that pick a step's role by
  themselves.
- `src/main/pairs/record.ts`: `picked` on an entry of the assignment
  ([[team-records]]).
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.fromBrief` passes
  `pickable` as `picks` to `leadValues`.
- `src/main/roles/builtin.ts`: `pickingSentence`, the taskmaster's
  `{{picking}}` ([[brief-values]]), with `PickStep` and `PickRole`.
  `resources/roles/taskmaster.md`: step 2.
  `resources/skills/leading-an-issue/SKILL.md`: "Roles of the project"
  ([[shipped-skills]]).
- `src/main/pairs/describe.ts`: `agentText`, the request on the timeline.
  `src/main/sessions/agents.ts`: `pairView`, the picked role in the agents
  pane ([[agents-pane]]).
- Tests: "decideRequests: picking the role that runs a step (#222)" in
  `src/main/pairs/requests.test.ts`; "PairService: the taskmaster picks the
  role that runs a step (#222)" in `service.test.ts`; `pickable`,
  `withPick`, `pickedFor` and `teamStepRole` in `assignment.test.ts`;
  "parseRequestArgs: pick (#222)" in `src/cli/request-args.test.ts`; the
  #222 cases of `builtin.test.ts`, `describe.test.ts`, `events.test.ts`,
  `src/main/events/log.test.ts` and `src/main/sessions/agents.test.ts`; and
  end to end, "a led team's taskmaster picks a project role at build" in
  `e2e/project-roles.spec.ts` ([[end-to-end-tests]]).

## How it works

**What the taskmaster is told.** Step 2 of its brief has `{{picking}}`,
after `{{choosing}}`, worked out when its brief is written ([[taskmaster]]).
`pickable` lists each step, of `before`, `build`, `review` and `after`, that
has a project role on whose built-in role the project has on: that built-in
role first, then those project roles, in the order of the project's roles.
With none, the value says "This project has no roles of its own: every step
runs its built-in role." Else it says the project has roles of its own, to
decide the way the skill says, to ask for a step not to run its built-in
role before any other request, one request per step, that a step it picks
nothing for runs its built-in role, and "In doubt, pick nothing.", then one
sentence per step:

```
At the build step: `worker` (Worker, built in): Implements the issue and opens its pull request; `game-dev` (Game dev): Builds gameplay in Godot.
```

All of it is one line, as every value is ([[briefs]]). How it judges, in
its skill's "Roles of the project": pick a project role when the issue's
work is what the role's description says; leave the built-in role when the
issue is about something else, or about more than the role knows; in doubt,
pick nothing. Pick before the step starts, and before choosing its model or
effort.

**The request.**

```sh
<request command> pick --step build --name game-dev
```

`--step` is `before`, `build`, `review` or `after`, never `lead`, so the
taskmaster never picks its own role. `--name` is a role's name
([[request-command]]).

**The rules.** After the first three rules of every request, the token, the
team running and the lead ([[requests]]), `decidePick` decides a pick. The
first that fails refuses. A pick needs no session list: it reads whether an
agent has a session from the team's record.

| The pick is refused when | Reason |
| --- | --- |
| It names no step or no role | A pick names its step and a role. |
| The team has no agent at the step and the project no role on there | This project has no role on at the build step. |
| The project has no role of that name | This project has no role named `<name>`. |
| The role is at no step, such as a role of yours | The `<title>` is at no step of an issue's path. |
| The role is at another step | The Game dev works at the build step, not the review step. |
| The role is off in the project | The Game dev is off in this project. |
| The step's agent has a session, or the step was started earlier in the same run | The Worker was already started. A pick counts only before its first start. |

The role at a step, which the last reason names, is the role of the team's
agent there, else the role the team would add there (`teamStepRole`). The
built-in role at the step can be picked too, which keeps it.

**Where it is kept.** `keepPick` reads the record again and, with
`withPick`, puts an entry for the picked role, marked `picked: true`, in the
place of every entry at that step in the team's assignment, where the first
of them was; with none there, such as the planner of a led team, it is
added at the end ([[team-records]]). The entry keeps what the taskmaster
chose for that step (`chosen`, [[lead-choice]]). The agent at the step, not
started yet, gives its place in the record to a new agent of the picked
role, `<role>-1` with a fresh token, made by `newTeamAgent`
([[new-team-agent]]), and the record is saved before any session starts. So
a team never has two roles at one step, and every lookup by an agent's
role, Restart, a bring-back, the approvers, the sign-off and a verdict's
step, finds the picked role with no case of its own. A role that is not
loaded is refused, "The role `<name>` is not loaded.", and a save that
fails, "Could not keep the pick: `<why>`."

**What holds it.** Restart and a change of model start the agent the
record has, the picked role's. An agent the team adds at a step later,
`addStepAgent`, is of the role `teamStepRole` gives: the role marked picked
there (`pickedFor`), while it is loaded, at that step and on, else the role
the project has on there (`stepRole`). So a planner a request brings in,
and a planner at the round limit, is the role picked at before
([[round-limit]]). `carryOutRequest` looks for the step's agent by its id,
then for an agent with no session at the step, so a start after a pick in
the same run starts the picked role's agent.

**With a choice of model and effort.** A pick and a choice work in either
order ([[lead-choice]]): `withPick` keeps `chosen`, `withChoice` keeps
`picked`, and `keepChoice` gives a choice to the role at the step as the
record is now, its agent's, else the one picked there.

**What the app writes.** The request line holds the `step` and the `name`
([[request-command]]). The answer is `request-done` with the `step`, the
outcome `picked` and the `role`, and no `agent` ([[event-log]]). On the
timeline the request shows as "asked to pick game-dev for the build step"
under the taskmaster, and the answer as "Done: picked Game dev for the
build step.".

**What you see.** In the agents pane the picked role's agent is listed by
its role's title, with its own drawing, else the shared emblem with its
letter ([[agents-pane]], [[icons-and-emblems]]).

## Decisions

- 2026-12-22 (#222, decided with Jacob): one role per step per issue. The
  taskmaster picks the built-in role at a step or one of its variants,
  before that step's agent first starts; with no pick, or no taskmaster, the
  built-in role runs. So the order of the agents, whose approval counts, who
  is told of a push and how rounds are counted stay as they were. This
  replaces decision 43 for project roles ([[decisions]]). The real case was
  a game dev worker for a Godot project. Ruled out: two roles at one step,
  one after the other or at once, which the issue's questions on order,
  approval and pushes were about.
- 2026-12-22 (#222, decided with Jacob): a picked role does all the
  built-in role at its step does, its approval, sign-off and conflicts
  included, since the app reads the step. A project role is never at
  `lead`, so the taskmaster is never picked.
- 2026-12-23 (#222): a pick replaces the entry and the unstarted agent at
  its step in place, with a new `<role>-1` and a fresh token, so "never two
  roles at one step" holds by the shape of the data. Ruled out: adding a
  second agent at the step.
- 2026-12-23 (#222): the pick lives in the assignment as `picked: true`, and
  `teamStepRole` reads it, so an agent the team adds at the step later is
  the picked role. Ruled out: a field of its own on the team's record; the
  assignment already outlives Restart and planning rounds.
- 2026-12-23 (#222): picking the built-in role is allowed, and keeps it.
  Only steps whose built-in role is on and that have a project role on are
  listed, so a project with no roles of its own sees no change, and a
  variant whose built-in role is off is not offered.
- 2026-12-23 (#222): a choice and a pick work in either order. The tests
  caught that `withChoice` rebuilt the entry and dropped `picked`, so it now
  keeps the rest of the entry.
- 2026-12-23 (#222): `{{picking}}` is sentences on one line, since
  `renderBrief` flattens a value. Ruled out: a Markdown list in the value,
  which ran together.
- 2026-12-23 (#222): the timeline uses the request line and the app's
  `Done:` answer, as for every request, with no new kind of line. The
  issue's wording, "The taskmaster picked Game dev for the build step", was
  an example.

## Gotchas

- A pick does not settle the before step: `nextBeforeStep` reads only
  `started`, `brought-back` and `skipped` at `before`. A led team stays
  "deciding" until the taskmaster's start or skip ([[led-teams]],
  [[requests]]).
- `{{picking}}` is worked out when the taskmaster's brief is written, but
  the rules read the project's roles at each request. A project role added
  or switched on after the taskmaster started is not in its brief, and a
  pick of it is still accepted.
- A picked role whose file is removed or made invalid while the team runs:
  `teamStepRole` gives the built-in role again for an agent added later,
  but the agent `keepPick` put at the step keeps the picked role's name,
  with no step and no approval that counts while the file is gone
  ([[teams]], Gotchas).
- A picked project role gets its own skills from its repo's own folder, not
  the team's checkout, also where the base folder holds several repos
  ([[skills]], [[agent-start]]). A picked role pack gets them from the
  nearest `.claude/skills/` above its file ([[role-packs]]).

## Known debt

- 2026-12-23 (#541): two exported interfaces are named `PickRole`, with
  different shapes: `src/main/pairs/requests.ts` (name, title, step, on) and
  `src/main/roles/builtin.ts` (name, title, description). They live in
  different modules, but the shared name is easy to mix up.
- 2026-12-23 (#541): the timeline names the role by its name in the request
  ("asked to pick gamedev") and by its title in the answer ("picked Game
  dev"). That is how other requests are shown, but it reads a little
  unevenly.
