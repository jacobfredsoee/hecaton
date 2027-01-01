---
title: Approval
summary: How an approval is given, with a review account or through the event log, who approves a team's pull request, what changes when it is your click on Merge, and where the count of agents whose approval counts is worked out.
updated: 2027-01-01
---

## What it does

Says how a team's pull request is approved, and by whom.

- **How.** With a review account, the reviewer posts a formal GitHub review
  as that account, and the Approved gate reads GitHub. Without one, the
  reviewer posts a comment as you, and the gate reads its verdict from the
  event log, where its report is bound to its token (decision 13, see
  [[decisions]]). The gate itself is on [[merge-gates]].
- **Who.** `nobody` (the project's Approved gate is off), `team` (the team's
  agents whose approval counts) or `you` (the gate is on and nobody in the
  team gives approvals, so your click on **Merge** is the approval). The
  merge gates, auto-merge, the agents pane, the team's status file and the
  settings all get the answer from one function, so they never disagree
  (#197, decision 29).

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
- `src/main/pairs/service.ts`: `reviewIdentity(settings)`, the project's
  `ReviewIdentity` (in `src/main/pairs/team.ts`), and whether its token file
  is there. `teamState` asks it each time it builds a team's state and keeps
  the answer as `TeamState.review`. Code given a state reads `state.review`
  and does not ask again: `decideTeam`'s check of the token file,
  `gatherGates`, and the reviewer's brief in `TeamAgentStarts.fromBrief` (#283,
  [[team-brief-values]]). So they all see the same review account.
  `TeamAgentStarts.signOff` (private) asks `teamApprovers(...) > 0` to know whether an approval will
  come, and so when the role at build signs off.
- `src/main/roles/builtin.ts`: `VerdictMode`, and `reviewerValues`, which fills
  the reviewer's brief with how to post its verdict
  (`resources/roles/reviewer.md`).
- `src/main/forge/gh.ts`: `listReviews`, the pull request's reviews.
- `src/main/pairs/service.ts`: `PairService.agentsSource`, the team as the
  agents pane shows it and its status file holds it, reads who approves
  through `approver()`, which calls `whoApproves` over `teamApprovers`.
- `src/main/ipc/handlers.ts`: `projects.getSettings` sends `newTeamApprovers`.
  `src/renderer/src/projects/SettingsDialog.tsx` asks `whoApproves` with it to
  offer auto-merge, or to say why not.
- `src/main/pairs/gates.ts`: `computeGates` counts the `approvalCounts` of its
  `agents` input itself, and the Approved gate reads the verdict of each of
  those agents, or the review account's reviews. `YOUR_CLICK` is the gate's
  reason when it is you. `PairService.agentFacts(record)` builds the input.
- Tests: `src/main/roles/builtin.test.ts`, the Approved tests of
  `src/main/pairs/gates.test.ts`, and `e2e/worker-only.spec.ts`.

## How it works

**How an approval is given.** A project has a review account when both
`reviewAccount` and `reviewTokenFile` are set ([[project-settings]]).

- **With a review account,** the reviewer posts a formal review as that
  account. The Approved gate reads the pull request's reviews on GitHub: the
  latest `APPROVED` or `CHANGES_REQUESTED` review by that account (its login
  in any letter case) must be `APPROVED` on the current head commit. Comments
  are ignored.
- **Without one,** the reviewer posts a comment as you. The Approved gate reads
  the event log: the latest accepted `verdict` of every agent whose role's
  approval counts must be `approve` on the current head commit. A report with
  a wrong token is rejected, and does not count. "Latest" is by the line's
  time, then by order in the log. A verdict's commit may be the head commit's
  first 7 or more characters.

**The reviewer's brief** says which of the two applies and gives the exact
commands. With a review account:
`GH_TOKEN="$(cat '<token file>')" gh pr review <pr> --repo <owner/name> --approve --body-file -`,
or `--request-changes`. The token is read inside the command, is never in the
brief, and is never printed. In Git Bash on Windows, `"$(cat '<token file>')"`
reads a file at a `C:\...` path with a space in it, checked with a made-up
value. A real review from a review account was not tried on Windows
(2027-01-01, #464). Without one: `gh pr comment <pr> --repo
<owner/name> --body-file -` for both. Either way the text ends with
`<!-- hecaton:verdict approve sha=<head commit> -->`, and the reviewer then
reports the same verdict and commit with the report command.

**Who approves (#197, decision 29).** `whoApproves` takes whether the
project's Approved gate is on, and how many of the team's agents have a role
whose approval counts. It reads no role name and not the review account.

| Approved gate | Agents whose approval counts | Who approves |
| --- | --- | --- |
| off | any | `nobody`: the gate is left out ([[merge-gates]]) |
| on | one or more | `team`: the team's agents, as above |
| on | none | `you`: your click on **Merge** is the approval |

**When it is you:**

- The Approved gate is open, with "Nobody in this team gives approvals. Your
  click on Merge is the approval.", with or without a review account, whose
  reviews are then not read.
- The button still says **Merge**, and is enabled once the other gates that
  are on are open. While it waits for your click, the badges and the strip say
  "ready to merge" ([[badges]], #198).
- Auto-merge is not offered ([[merging]]), and the settings say why
  ([[project-settings]]).

A project with its reviewer switched off runs such a team (#198): the worker
alone, with the librarian if the project has it on, since the reviewer is the
only built-in role whose approval counts ([[teams]]).

**The counts.**

- A role's approval counts when its file says `approval-counts: true`. Of the
  built-in roles only the reviewer has it. Your own roles never do (decision
  43): `betaRuleBroken` in `src/main/roles/loader.ts` rejects one that says
  so. A project role takes it from the built-in role at its step
  ([[role-files]]), so a variant of the reviewer the taskmaster picked for
  review counts, and a variant of the worker does not (#222,
  [[lead-pick]]).
- `teamApprovers` counts agents, not roles: a team with two agents of one role
  whose approval counts has two. Each agent's role is looked up by name in the
  project's roles ([[roles]]) as they are at the call, so a team keeps its
  roles (#198). An
  agent whose role is not loaded, such as one whose file was removed or is
  invalid, does not count.
- `newTeamApprovers` counts roles, before there are agents: the roles at build,
  review and after that the project has on.
- `whoApproves` with the Approved gate off says `nobody`; with it on, `team`
  for one approver or more, `you` for none.
- `computeGates` does not take the count. It takes each agent's facts, counts
  those whose approval counts, and asks `whoApproves`. The same facts give the
  Approved gate the agents whose verdicts it reads.

## Decisions

- 2026-12-15 (#245): one function, `teamApprovers`, counts a running team's
  approvers. `PairService.approver()` (which `agentsSource` also reads) and `TeamAgentStarts.signOff` call it,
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
- With a review account the gate looks at no agent: one `APPROVED` review from
  the account on the head opens it, however many agents' approval counts.
- With a review account, only the gate reads GitHub. The start of the after
  step, the hand-offs and the badges' "approved" still come from the
  `verdict` reports in the log.
- Only the agents at the review step get the review account's commands. The
  worker and the librarian do not post as it.
- The Approved gate's reason "No one in this team gives approvals." in
  `src/main/pairs/gates.ts` is never reached: the gate's own check runs only
  when `whoApproves` says `team`.
- A review account whose token file does not exist stops the reviewer from
  starting: "The review token file <path> does not exist, so the reviewer was
  not started. Create it, or change the review account in Settings."
- `PairService.approver()` reads the project's roles again at each call. Code
  that already holds the team's facts, `state.agents` from `agentFacts`, can
  get a different answer if a role file changed in between: see [[roles]].
- `carryOutRequest` and `advance`, for the after step's kickoff, in
  `src/main/pairs/service.ts` ask
  `state.agents.some((agent) => agent.approvalCounts)`. They ask whether, from
  facts already looked up, and count nothing, so they do not use
  `teamApprovers`.

## Known debt

- 2026-12-15 (#278): `gatherGates` in `src/main/pairs/service.ts` decides
  whether to read the review account's reviews with `PairService.approver()`,
  which reads the project's roles after two `await`s, while `computeGates` uses
  `state.agents`, read before them. If a role file's `approval-counts` changes
  in that window, the two disagree for one gather, and the Approved gate fails
  closed ("The reviews could not be read.") until the next. Before #245 both
  read `state.agents`. Rare and safe, so it was let go.
