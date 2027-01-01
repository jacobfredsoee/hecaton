---
title: Teams
summary: Which roles make up a team, worked out from role facts and never from a name; what each fact decides; that a team keeps the roles it started with, but for the taskmaster's pick; a team with no reviewer; and a team of one planner that clarifies its issue.
updated: 2027-01-01
---

## What it does

The app runs a team on an issue, not a fixed pair: the reconciler works on
the team's assignment (decision 23, see [[decisions]]) and on the facts of
its roles, never on a role's name ([[reconciler]]). Which roles take part
comes from the loaded roles and the project's role switches (#198,
[[project-settings]]). A new project has every built-in role on (#326), so
its team is the taskmaster, which leads it, the worker, the reviewer and
the librarian. The planner joins only when the taskmaster has the issue
planned first or sends it back to planning ([[led-teams]]), or at the round
limit ([[reconciler]]). A project added before #326 keeps the team it had:
the worker and the reviewer, the worker alone with the reviewer switched
off, and the librarian after them when it is on.
**Clarify** starts a team of its own: one planner that clarifies the issue
with you (#206).

## Where the code is

- `src/main/pairs/assignment.ts`: `TEAM_STEPS`, `teamRoles`,
  `defaultAssignment`, `startingRoles`, and `clarifyRole` and
  `clarifyAssignment` (#206). `inPath` keeps project roles out of the
  rules that pick a step's role by themselves (#533), and `teamStepRole`
  gives the role a team runs at a step, the one the taskmaster picked
  included (#222, [[lead-pick]]). `roleAssignment` builds each role's
  `{ role, model, effort }` for them (#377, [[models-and-effort]]).
- `src/main/pairs/service.ts`, on `PairService`: `assignment`, the team of
  an issue from the project's settings as they are now; `agentFacts`, which
  reads each agent's facts from the project's roles on every run;
  `startClarify` and `advanceClarify`. `restartAgent` starts a removed
  planner again with `TeamAgentStarts.planner` and `clarifyRestartKickoff`.
- `src/main/pairs/clarify.ts`: `decideClarify` and `hasPlanned`.
- `src/main/pairs/decide.ts`: `decide` and `workedOn`, with the `clarify`
  start.
- `src/main/pairs/record.ts`: `isClarify`.
- `src/main/roles/builtin.ts`: `WHO_REVIEWS` and `workerValues`, and
  `clarifyKickoff` and `clarifyRestartKickoff`.
- Tests: `src/main/pairs/assignment.test.ts`, `clarify.test.ts`,
  `decide.test.ts` and `service.test.ts`, and `e2e/worker-only.spec.ts` and
  `e2e/clarify.spec.ts` ([[end-to-end-tests]]).

## How it works

**Which roles run on an issue (#198).** When an issue starts, `teamRoles`
works out its team: every loaded role that has a step this team runs and is
on in the project, except a project role (#533), which runs a step only when
the taskmaster picks it ([[lead-pick]]). The role at lead comes
first (#211), then build, review and after (#217), the order of
`TEAM_STEPS`. A role with no step, or at `before`, is left out. The role at `before` runs alone on an
issue from Clarify (below), or joins a running team when a request or the
round limit brings it in (#208, [[requests]]; #207, [[round-limit]]). Each
role gets the model and effort of [[models-and-effort]].

**A team keeps the roles it started with.** Its record holds role names
([[team-records]]), and their facts are read from the project's roles, the
library's, then its own project roles, then the role packs it loaded
(`roles(projectId)`, [[roles]], [[role-packs]]), on
every run, so a team keeps running across an update of the role files.
Switching a role off changes the issues started afterwards, and a queued
issue gets its team when it starts ([[queue]]). So whether a team has the
after step is settled at Start (#217). Besides the agents a team adds at
`before` or for a question, the one change after Start is the taskmaster's
pick, which puts another role at a step in place of the one there, before
that step's agent first starts ([[lead-pick]]).

**What each fact decides** ([[role-files]] has the role files):

- `step`: when the role runs, and so who is handed what. The role at `lead`
  starts at Start, and the role at `build` once the lead has settled the
  before step (#211); with no role at `lead` on, the role at `build` starts
  at Start. The roles at `review` start once the pull request is reported
  and GitHub confirms it, are handed each push, and their verdicts must be
  in before a fix is handed off. The roles at `after` start once the pull
  request is approved and signed off, and the merge waits for them
  ([[path]]). A verdict goes to the agent that pushed the head it reviewed,
  failed checks to the agent that reported the pull request, and a conflict
  to whoever wrote the files ([[hand-offs]]). Which sign-off section a brief
  gets goes by the step as well, and the after step waits for the sign-off
  of the agent that reported the pull request ([[sign-off]]). None of these
  reads a role's name, so a project role the taskmaster picks for a step
  does each as the built-in role there would (#222).
- `approval-counts`: whose verdict the Approved gate reads ([[approval]]),
  and whose approval the after step waits for.
- `edits-files`: what the role may change. The brief from the agent bar
  reads it (`barFiles` in `src/main/roles/bar-brief.ts`); the decisions of
  the path do not.

For the built-in roles, the agents at review and those whose approval
counts are the same: the reviewer.

**A team with no reviewer (#198).** In a project with the reviewer switched
off, an issue's team is the worker alone from Start to merge, with the
librarian after it when that is on. Once its pull request is reported it is
"waiting to merge", then "ready to merge" once its gates are open, or
"merging" with auto-merge on (`describePair`, `mergeStage`):

```
(queued) -> start -> implementing -> waiting to merge -> ready to merge -> merged -> cleaned up
```

- Start starts the worker, and the agents pane shows one agent under the
  issue.
- When it reports its pull request, nobody is started, and GitHub is not
  asked for it.
- The merge follows [[approval]]: with the Approved gate on, your click on
  Merge is the approval and there is no auto-merge; with it off, auto-merge
  merges once the other gates are open.
- Failed checks and a conflict are handed to the worker as soon as it is
  idle, with no verdict to wait for first. There are no rounds, so there is
  no round limit.
- Its brief says "Nobody reviews this pull request." (`WHO_REVIEWS`). The
  lines about a verdict stay in it; they never arrive.
- Its badges and strip never say "in review", "approved" or "waiting for
  reviewer", and show no round ([[badges]]).

**A team that clarifies its issue (#206).** **Clarify** on an issue's row or
view ([[issue-list]], [[issue-view]]) starts a team of one: the role at
`before` the project has on, the planner, found by its step by
`clarifyRole`, never by its name, and never a project role. With none on, it
is refused: "No role in this project clarifies issues. Switch the Planner on
in Settings." The main process decides, so two clicks at once start one
team.

- **Refused**, with the reason shown where a refused Start shows it, when
  the issue is not in the list, a team runs on it ("A team is already
  working on `<key>`."), or it is queued ("#12 is queued. Remove it from the
  queue first."). `decide` takes Clarify with the starts, in the order they
  came.
- **It starts at once.** It is never queued and takes no place under "Teams
  at once". It starts on a blocked issue with no **Start anyway**, and on
  one with an open pull request.
- **Its record** ([[team-records]]): one role, on the project's model and
  effort for it, with checkout `none`, so no slot and no branch: it reads
  the repo's own folder and changes no files. Its one agent is `planner-1`
  with a fresh token, and auto-merge is off. Its log starts with `started`,
  and its brief, the role's brief for an issue (#205), is written to
  `briefs/` as any team agent's is ([[agent-start]]).
- **Its session** is `hecaton-<project>-<number>-planner`
  ([[session-names]]), in the project's base folder, with the first prompt
  "Clarify issue `<key>` with the human. Your brief has the steps."
- **It is not a team working on its issue** (#117): no team can wait for
  it, and a team waiting for that issue leaves as it would with no team
  there ([[queue]]). While it runs, Start on the issue is refused as for any
  team.
- **No pull request, no hand-offs.** No reviewer is started, no gates are
  read, and it never merges. The app types nothing into it: you answer its
  questions in its terminal. A request to it is refused, since it has no
  agent that leads it. A `needs-you` report needs you as for any team.
- **Done.** Once its planner reports `planned`, `decideClarify` says what is
  left: stop its session (stopped, not removed, so the conversation is
  kept) once the session list has loaded, then mark the team `done`. The
  issue list is fetched again at once, so the issue view shows what the
  planner wrote, and the issue is back under Ready or Blocked with Start and
  Clarify. It merged nothing, so its row is never flagged as still open
  after a merge. Clarify again starts a new team; Start begins the path.
- `failed`, or its session gone, shows and needs you, as for any agent of a
  team. **Restart** on a stopped planner resumes it, and one whose session
  was removed starts again with its brief and "You were started again.
  Re-read issue `<key>` and its comments, and go on clarifying it with the
  human. Your brief has the steps." **Stop** stops the team.

## Decisions

- 2026-12-22 (#533, #222): a project role joins no issue's path by itself,
  even while it is on: `teamRoles`, `clarifyRole` and `questionRole`, and so
  `stepRole`, `defaultAssignment`, `clarifyAssignment` and
  `newTeamApprovers`, skip it (`inPath`), and take the built-in role at each
  step. Since #222 only the taskmaster's pick puts one at a step
  ([[lead-pick]]), so Start, Clarify, a question librarian and a team with
  no taskmaster take the built-in roles. The rule reads the role's source,
  `project`: a role of yours has no step but can be `read-only-from-bar`,
  and `questionRole` could already pick one. Ruled out: keeping the rules to
  built-in roles, which would have changed what your own roles do.

## Gotchas

- Code that means the worker finds the agent at build by its step, never
  the first agent of the record: in a led team that is the taskmaster
  ([[team-records]]).
- A role file removed or made invalid while a team runs leaves its agents
  with no step and no approval that counts, since `agentFacts` reads them
  on every run. The merge hold lifts with it ([[merge-gates]]).

## Known debt

Nothing yet.
