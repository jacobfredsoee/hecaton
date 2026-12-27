---
title: Auto queue
summary: The per-project switch that queues every open issue a team can take, also new ones: its five rules, when it looks, how it asks `PairService` like you do, whose issues it takes, how an issue is taken out and brought back, the labels it leaves alone, and what you see.
updated: 2026-12-27
---

## What it does

A project's **Auto queue** switch (#430), off by default, queues every open
issue a team can take without anyone pressing Start, and keeps doing so as
new issues appear, such as the follow-ups and `tech-debt` issues the teams
file. While it is on, each fetch of the project's issue list ends with one
look: every issue under Ready or Blocked that passes the five rules below is
queued, a Ready one as **Start** queues it and a Blocked one as **Start when
unblocked** does ([[queue]], [[blocked-by]]), lowest number first. Issues
with a label it leaves alone, by default `idea` and `needs:human`, are never
queued. Turning it off queues nothing new, and what is queued stays.

The switch is at the top of the issue list ([[issue-list]]) and in the
settings, with the labels it leaves alone ([[project-settings]]).

## Where the code is

- `src/main/pairs/auto-queue.ts`: `autoQueuePlan`, the pure rule, and
  `lastTeamLets`, rule 5; `AutoQueue`, which runs one look per project at a
  time (`run`, `look`) and keeps the answers about authors (`canPush`,
  `CAN_PUSH_RECHECK_MS`).
- `src/main/pairs/service.ts`, on `PairService`: `autoQueue`, a start request
  marked `auto`; `leaveAlone`, a removal that does not take the issue out;
  `takenOut` and `forgetTakenOut`. In `carryOut`, Remove calls
  `setTakenOut`, and so does `acceptStart` for a start by hand; so does
  `stopPair`. `startPair` and `queuePair` mark the team `autoQueued`, and
  `startPair` writes `auto-queued` before `started`.
- `src/main/pairs/record.ts`: `autoQueued` on the record, and `takenOut` in
  the file, with `PairStore.takenOut` and `setTakenOut`.
- `src/main/forge/forge.ts` and `gh.ts`: `Forge.canPush` and the issue's
  `author` ([[forge]]).
- `src/main/forge/issue-list.ts`: the `onRefreshed` option, called at the
  end of each `refresh`; `autoQueued` on `PairOfIssue` and on the row's
  pair; `autoQueue` on the view, for the switch.
- `src/main/index.ts`: builds `AutoQueue` and calls its `run` from
  `onRefreshed`.
- `src/main/ipc/handlers.ts`: `issues.setAutoQueue`, and the settings save
  that fetches the list when it turns auto queue on.
- `src/main/projects/store.ts`: `ProjectStore.setAutoQueue`, and the
  defaults of `autoQueue` and `autoQueueLeaveAlone` in `settingsSchema`.
  `src/shared/projects.ts`: `DEFAULT_LEAVE_ALONE`.
- `src/renderer/src/issues/IssuesPane.tsx`: `AutoQueueSwitch`. The "auto"
  mark is drawn by `StartAction` in `IssueParts.tsx` and `QueuedPair` in
  `src/renderer/src/agents/AgentsPane.tsx`, styled by `.auto-queued` in
  `styles.css`.
- Tests: `src/main/pairs/auto-queue.test.ts`; the auto queue cases of
  `service.test.ts`, `store.test.ts`, `settings.test.ts`,
  `handlers.test.ts`, `gh.test.ts`, `issue-list.test.ts` and
  `describe.test.ts`; and `e2e/auto-queue.spec.ts` ([[end-to-end-tests]]).

## How it works

**The five rules** (`autoQueuePlan`). An issue under Ready or Blocked is
queued when all of these hold:

1. It has no label from `autoQueueLeaveAlone`, matched exactly, case and
   all: `Needs:Human` is not `needs:human`, though both are drawn yellow
   ([[label-colours]]). An issue with a label the project hides is never in
   the groups, so it is never queued either.
2. No open pull request closes it. No team runs on it, is queued for it or
   clarifies it: such an issue is under Running or Queued, not Ready or
   Blocked.
3. Its author can push to the repo (below).
4. You did not take it out (below).
5. Its last team lets it (`lastTeamLets`): it has no team, or its last team
   clarified it (#206) and is done (see Decisions).

The picks, Ready and Blocked together, are sorted by issue number, lowest
first, as the list sorts them (#241).

**A look** (`AutoQueue.look`). Nothing happens while the switch is off or
the list is not settled ([[queue]]). Otherwise it loads the project's
records, reads the groups before the label filter, forgets the taken-out
keys whose issue is closed, works out the plan with every author allowed,
asks GitHub about the authors of the issues left, and works out the plan
again with the answers. Then it sends all its requests at once: `leaveAlone`
for each team to take out, then `autoQueue` for each issue to queue, in
order. Requests sent together land in one reconciler run, in the order sent
([[reconciler]]), so a blocker queued first counts as worked on for the
issue it blocks, and that one can wait for it. Looks of one project never
overlap: one asked for during another runs once more after it (`run`). A
look never throws; an error is logged.

**When it looks.** At the end of every fetch of the project's list
(`onRefreshed`, after the window was sent the list), whatever started the
fetch ([[issue-list-fetch]]). Turning the switch on, from the list or with a
settings save, fetches the list once, so it looks at once. It has no polling
of its own.

**Through `PairService`, like you.** Auto queue's starts are ordinary start
requests with `auto: true`, decided by `decide()` as yours are, so the cap,
the line, the blocker rules and every refusal stay in one place ([[queue]]).
A refused one, such as an issue a team already works on, is dropped
quietly; the next look asks again if the rules still let it. Its team is
marked `autoQueued` on its record ([[team-records]]), and keeps the mark
once it starts.

**Whose issues** (rule 3). Only the authors of issues every other rule lets
through are looked up, once per author and repo in a look, with
`Forge.canPush` ([[forge]]): yes for `admin` and `write`, which is also what
GitHub reports for `maintain`. An answer is kept 10 minutes
(`CAN_PUSH_RECHECK_MS`). One GitHub could not give is not kept, so the
issue waits for the next look. The issues the agents file are opened with
your login, so they count.

**Taken out by you** (rule 4). Each project keeps the keys of the issues
you took out of auto queue, `takenOut` in its pairs file ([[data-on-disk]]),
written only when it changes:

- **Remove** from the queue adds the issue's key.
- **Stop** adds it. The window's Stop, through `pairs.stop`, is the only
  caller of `PairService.stop`, so every stop is yours.
- **Start**, **Start anyway** and **Start when unblocked** by hand take the
  key out again, whether the team starts, is queued or waits. **Clarify**
  does not, as the issue names Start, and auto queue's own starts never do.
- A key is forgotten once `IssueListService.detail` says its issue is
  `closed`, which it says only when the issue is missing from its repo's
  complete list ([[issue-view]]). Reopened, the issue can be queued again.

**A leave-alone label on a queued issue.** A team auto queue queued that has
not started, in line or waiting for its blockers, leaves the queue quietly
once a fetch shows its issue with a leave-alone label: `leaveAlone` removes
its record, not as failed and without taking the issue out, so once the
label is gone the issue can be queued again. A team you queued by hand
stays.

**What you see.** A team auto queue queued has a small "auto" mark, with the
tooltip "Queued by auto queue", after its place in line or its "waits for",
on its row under Queued in the issue list and in the agents pane
([[agents-pane]]). Its event log starts with `auto-queued`, written just
before `started`, so its timeline's first line reads "Queued by auto queue"
([[event-log]]). Nothing else differs: its team, gates and merge run as for
an issue you queued.

## Decisions

- 2026-12-17 (#430): a project can queue every open issue a team can take,
  also new ones, with one switch, off by default, so the follow-ups and
  `tech-debt` issues the teams file get queued without Jacob pressing Start
  on each. It leaves alone issues with a leave-alone label, `idea` and
  `needs:jacob` by default, `needs:human` since #552 ([[project-settings]]);
  issues whose author cannot push, since agents would run on a stranger's
  text with nobody reading it first; issues you took out; and issues whose
  last team failed, since those need you. It looks only after a fetch of the
  list, with no polling of its own. Ruled out: a limit on how many issues it
  may start a day, as turning the switch off is the brake; and one switch
  for all projects.
- 2026-12-20 (#430): auto queue asks `PairService` with ordinary start
  requests, so it can do nothing Start could not. Its rule is the pure
  `autoQueuePlan`; `AutoQueue` only gathers its input and carries it out.
- 2026-12-20 (#430): rule 5, "its last team did not fail", is read as: no
  team, or a clarify team that is done. A stopped team is already rule 4,
  also for teams stopped before the taken-out list existed. Ruled out:
  letting a merged or done team's issue through, since queuing it in the
  minutes before GitHub closes it would start a second team on finished
  work.
- 2026-12-20 (#430): the taken-out list lives in the pairs file, next to the
  teams it is about, not in `projects.json` with the settings. Only Start,
  Start anyway and Start when unblocked by hand take an issue off it, as the
  issue names Start; Clarify does not.
- 2026-12-20 (#430): GitHub is asked about authors last, only for the
  issues every other rule lets through, so a list of fifty issues by one
  person costs one call. An answer is kept 10 minutes and an error is not
  kept.
- 2026-12-20 (#430): a leave-alone label takes out only auto queue's own
  teams that have not started, and does not take the issue out. Ruled out:
  removing a team you queued by hand, since you chose it.
- 2026-12-27 (#549): a public repo, where anyone can open an issue, needs
  no filter of its own. Auto queue never takes an issue whose author cannot
  push (rule 3), so a stranger's issue gets a team only when you start one
  by hand. Ruled out: a new filter in the issue list.

## Gotchas

- Auto queue sees a new issue only after a fetch. A project in the
  background, or one whose window is not focused, is fetched only while a
  team runs or waits in it ([[issue-list-fetch]]). So once its last team is
  done, a new issue waits until you select the project.
- A queued team has no event log until it starts ([[queue]]), so until then
  only the "auto" mark says auto queue queued it.
- An issue whose clarify team is done counts as one auto queue can take: a
  Clarify followed by auto queue starts a team on it at the next look.
- An issue with no author, such as one from a deleted account, or a bot's
  `app/...` login, is never queued: `canPush` says no without asking GitHub.
- In the end-to-end tests, `ghIssue` gives an issue no author unless a spec
  passes one, so auto queue never takes it ([[fake-gh-helpers]]).

## Known debt

- 2026-12-20 (#491): Remove in `PairService.carryOut` deletes the record and
  then, after a file write, adds the key to `takenOut`. A look that reads
  the groups inside that write sees the issue as Ready and not taken out,
  and queues it again. Adding the key before the removal would close the
  window.
- 2026-12-20 (#491): a team auto queue placed in line can start, when a
  place frees in the same run, before the next fetch shows a new
  leave-alone label. "Leaves the queue before it starts" holds only as far
  as a fetch has seen the label first.
- 2026-12-20 (#491): an author GitHub answers 404 for is asked again, with a
  warning in the log, at each look, since `AutoQueue` keeps no error.
- 2026-12-20 (#491): the "auto" mark is written twice, in `QueuedPair` in
  `src/renderer/src/agents/AgentsPane.tsx` and `StartAction` in
  `src/renderer/src/issues/IssueParts.tsx`. Two copies, so they are left
  apart.
- 2026-12-20 (#491): `src/main/pairs/auto-queue.test.ts` has its own `row()`
  that builds a full `IssueRow`, the second such builder after the one in
  `src/main/forge/label-filter.test.ts`. Two copies, so they are left apart.
