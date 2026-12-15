---
title: Approval
summary: Who approves a team's pull request, and where the count of agents whose approval counts is worked out.
updated: 2026-12-15
---

## What it does

Says who approves a team's pull request: `nobody` (the project's Approved gate
is off), `team` (the team's agents whose approval counts) or `you` (the gate
is on and nobody in the team gives approvals, so your click on **Merge** is
the approval). The merge gates, auto-merge, the agents pane, the team's status
file and the settings all get the answer from one function, so they never
disagree (#197, decision 29).

The rules of the approval itself, the review account or the event log, the
table of who approves and what "you" changes in the window, are in
[`docs/design.md`](../design.md), section 14, until #266 moves them here.

## Where the code is

- `src/shared/approval.ts`: `whoApproves({ approvedGate, approvers })`, pure,
  and the type `Approver`. Shared by the main process and the window.
- `src/main/pairs/assignment.ts`: the two counts it takes.
  - `teamApprovers(roles, roleNames)`: for a running team, how many of its
    agents have a role whose approval counts.
  - `newTeamApprovers(roles, rolesOn)`: for a team not started yet, how many
    of the roles `teamRoles` would start have one.
- `src/main/pairs/service.ts`: `PairService.approver(gates, record)` is
  `whoApproves` over `teamApprovers`. Every question in the service of who
  approves goes through it:
  - `runOnce`: a request to turn auto-merge on is refused for a team you
    approve.
  - `autoMerge`: gives `decideAutoMerge` its approver.
  - `gatherGates`: whether to read the review account's reviews at all.
  - `mergePair`: an automatic merge of a team you approve is refused.
- `src/main/pairs/service.ts`: `signOff()` asks `teamApprovers(...) > 0` to
  know whether an approval will come, and so when the role at build signs off.
- `src/main/index.ts`: `pairSource`, the team as the agents pane shows it and
  its status file holds it, calls `whoApproves` over `teamApprovers`.
- `src/main/ipc/handlers.ts`: `projects.getSettings` sends `newTeamApprovers`.
  `src/renderer/src/projects/SettingsDialog.tsx` asks `whoApproves` with it to
  offer auto-merge, or to say why not.
- `src/main/pairs/gates.ts`: `computeGates` counts the `approvalCounts` of its
  `agents` input itself, and the Approved gate reads the verdict of each of
  those agents. `PairService.agentFacts(record)` builds that input.

## How it works

- A role's approval counts when its file says `approval-counts: true`. Of the
  built-in roles only the reviewer has it. Your own roles never do (decision
  43): `betaRuleBroken` in `src/main/roles/loader.ts` rejects one that says
  so.
- `teamApprovers` counts agents, not roles: a team with two agents of one role
  whose approval counts has two. Each agent's role is looked up by name in the
  [[roles]] library as it is at the call, so a team keeps its roles (#198). An
  agent whose role is not loaded, such as one whose file was removed or is
  invalid, does not count.
- `newTeamApprovers` counts roles, before there are agents: the roles at build,
  review and after that the project has on.
- `whoApproves` reads neither a role name nor the review account. With the
  Approved gate off it says `nobody`; with it on, `team` for one approver or
  more, `you` for none.
- `computeGates` does not take the count. It takes each agent's facts, counts
  those whose approval counts, and asks `whoApproves`. The same facts give the
  Approved gate the agents whose verdicts it reads.

## Decisions

- 2026-12-15 (#245): one function, `teamApprovers`, counts a running team's
  approvers. `PairService.approver()`, `pairSource` and `signOff()` call it,
  so a change to how a role's approval is read (#222) is made once. Ruled out:
  the four inline lookups and counts it replaced, which had to change
  together.
- 2026-12-15 (#245): `computeGates` keeps counting its own `agents` facts.
  Ruled out: an approver count in `GatesInput`, since the Approved gate needs
  each approver's facts anyway to find its verdict, and a count beside them
  would be a second input that could disagree with them.
- 2026-12-15 (#245): `PairService.approver()` takes the gate switches, not the
  project, because `gatherGates` has only `state.gateSwitches`. That let all
  its callers use it, and `approverOf()` went. Ruled out: keeping
  `approverOf()` for the callers that hold the team's state, which left a
  second way to count.

## Gotchas

- "Approver" names two things. The type `Approver` is who approves (`nobody`,
  `team`, `you`). The number `approvers`, and `teamApprovers` and
  `newTeamApprovers`, are the agents or roles whose approval counts.
- `PairService.approver()` reads the role library again at each call. Code
  that already holds the team's facts, `state.agents` from `agentFacts`, can
  get a different answer if a role file changed in between: see [[roles]].
- `carryOutRequest` and `startAfterStep` in `src/main/pairs/service.ts` ask
  `state.agents.some((agent) => agent.approvalCounts)`. They ask whether, from
  facts already looked up, and count nothing, so they do not use
  `teamApprovers`.

## Known debt

- 2026-12-15 (#278): `gatherGates` in `src/main/pairs/service.ts` decides
  whether to read the review account's reviews with `PairService.approver()`,
  which reads the role library after two `await`s, while `computeGates` uses
  `state.agents`, read before them. If a role file's `approval-counts` changes
  in that window, the two disagree for one gather, and the Approved gate fails
  closed ("The reviews could not be read.") until the next. Before #245 both
  read `state.agents`. Rare and safe, so it was let go.
