---
title: Issue list
summary: How a project's open issues are grouped and sorted, where the list sits in the right pane with the Auto queue switch at its top, Clarify on a row, how a row's buttons sit on its line, and how a pair is matched to its issue's row.
updated: 2026-12-27
---

## What it does

The issue list shows the open issues of every repo in a project, in five
groups: Running, Queued, Ready, Blocked and Has open PR. In a project with
more than one repo, each row is tagged with its repo's name. An issue that has
a pair shows it on its row.

Issues with a label the project hides (`hiddenLabels`) are left out. No label
is hidden by default ([[project-settings]]), so an issue labelled
`needs:human` is listed in the group its state puts it in, with its labels
shown like any other, and you can ask an agent (with "New agent") to work out
what it needs from you. The app reads no meaning into labels: only the colour
of a label's pill depends on its name ([[label-colours]], #125).

A row can be started, clarified and selected: a selected issue shows in the
middle of the window ([[issue-view]]). Its "Blocked by" lines and **Start
when unblocked** are on [[blocked-by]], and the **Filter** control that
narrows the list by label is on [[label-filter]]. The **Auto queue** switch
at the top of the list, which queues every issue a team can take, is on
[[auto-queue]]. The list fills the right pane under the project box with the
base folder, **Rescan** and the repos ([[projects-and-repos]]). When it is
fetched is on [[issue-list-fetch]].

## Where the code is

- `src/main/forge/issue-list.ts`: `PairOfIssue`, a pair as the list needs it;
  `groupIssues`, which groups and sorts the issues; `clarifyAction`; and
  `IssueListService`, which fetches through the `Forge` ([[forge]]), groups
  and refreshes. Its `groups()` is before the label filter, and is what
  pairs and auto queue read; `view()` is narrowed by the [[label-filter]]
  and goes to the window, with whether auto queue is on; `detail()` answers
  `issues.get`. Its option `onRefreshed` is called once at the end of each
  `refresh`, after the window was sent the list: auto queue looks then
  ([[auto-queue]]).
- `src/main/index.ts`: builds each `PairOfIssue` from the project's pairs, for
  the service's `pairs` option, and gives pairs the unfiltered groups.
- `src/shared/issues.ts`: what the window gets, such as `IssueRow`,
  `IssueListView`, `IssueDetail` and `IssueKey`. It also holds the one list of
  the five groups, `ISSUE_GROUPS` (in the order the list shows them), the
  type `IssueGroupName` derived from it, and `issueRows(groups)`, the rows of
  every group in that order. `issue-list.ts`, `IssuesPane.tsx` (the order of
  its groups and its empty check), `label-filter.ts` (counting labels) and
  `issuesForPairs` in `index.ts` read from them. It also holds
  `pullRequestUrl` and `issueUrl`, the one place that writes the web address
  of a pull request and an issue ([[architecture]]); `groupIssues` uses
  `issueUrl` for a blocker's link. Its test is `src/shared/issues.test.ts`.
- `src/renderer/src/issues/`: `IssuesPane.tsx` draws the pane, the groups,
  a row's lines and `AutoQueueSwitch`; `IssueParts.tsx` the row's parts,
  with `CLARIFY_TIP`, `ClarifyAction`, `ClarifyNote`, `StartAction` and
  `StartError`.
- `src/renderer/src/styles.css`: a row's line (`.issue-line`), its start
  buttons (`.issue-start`), a blocked row's line of starts (`.issue-actions`)
  and the issue view's actions (`.issue-view-actions`).
- IPC: `issues.list`, `issues.get`, `issues.refresh`, `issues.setAutoQueue`,
  `pairs.clarify`, and the event `issues.changed`.
- Tests: `src/main/forge/issue-list.test.ts`, and `e2e/issues.spec.ts`,
  `blocked.spec.ts` and `clarify.spec.ts`.
  `test/helpers/issues.ts` holds `rowPair`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use.

## How it works

**The groups.** `groupIssues(repos, hiddenLabels, external, pairs, now)` is a
pure function: it takes the fetched issues, pull requests and pairs and
returns the groups, so it is tested without Electron.

| Group | Rule |
| --- | --- |
| Running | A pair is starting or running on the issue. A team that clarifies it (#206) says "Clarifying" where a pair says "Running". |
| Queued | A pair waits its turn for it (#100), with its place in line ("1st in line"), the next one first. Then the pairs waiting for their blockers (#117), with "waits for #111, #103" (their open blockers) instead of a place. A pair auto queue queued has an "auto" mark after either ([[auto-queue]], #430). |
| Blocked | No pair is running or queued, and at least one blocker is open. Shows the blockers, with "Start anyway" and "Start when unblocked" under them. |
| Has open PR | No pair is running or queued, no blocker is open, and an open pull request closes it. Has no Start: the main process refuses one with "An open pull request already closes owner/name#N." |
| Ready | Every other issue: no pair running or queued, no open blocker and no open pull request. |

A pair that failed, was stopped, merged or is done no longer puts its issue
under Running: the issue goes back to the group its state puts it in, with the
pair still on its row. Blocked wins over Has open PR, because a blocker locks
the merge (decision 5, see [[decisions]]).

Each group is sorted by issue number, lowest first, apart from Queued, which
keeps its line (#241). In a project with several repos, the same number in two
repos follows the order of the project's repos ([[projects-and-repos]]).

**Clarify (#206).** In a project with a role at the before step on, the
planner, the rows under Ready, Blocked and Has open PR have **Clarify** next
to their start buttons, with the tooltip "Starts the planner on this issue. It
asks you until the issue is clear, then updates it." One click starts a team
of one planner on the issue ([[teams]]), and the button says
"Clarifying" while it starts; a double click asks once, with `useOneAtATime` ([[window]], #394). Whether a row has it comes from the main process
with the row (`clarify`, from the pure `clarifyAction`):

- none when no role at the before step is on;
- disabled while a team is starting or running on the issue ("A team is
  working on this issue.") or it is queued ("This issue is queued. Remove it
  from the queue first.").

A row shows Clarify only while it can be used, so a row under Running or
Queued has none. The issue view keeps it, disabled, with "Clarify: " and the
reason under its actions.

**A row's buttons (#310).** A row's first line (`.issue-line`) is a flex
line with a 6 px gap: the number, the title, then the row's buttons together
at its right end, whatever the title's length. The start buttons (**Start**,
**Start anyway**, **Start when unblocked** and **Clarify**) have the class
`issue-start`, whose `margin-left: auto` pushes them right, and only the
first start on a line keeps it: `.issue-start ~ .issue-start` sets the margin
of the ones after it to 0, so they sit one gap after it. Under Running and
Queued, the pair's state ("Running", "1st in line") pushes right the same
way. A blocked row's starts sit on a line of their own under its blockers
(`.issue-actions`), aligned right, so its title keeps its width. In the
issue view the actions sit in `.issue-view-actions`, which is only as wide as
they are, so an automatic margin there, such as the one the place in line
(`.issue-queued`) keeps, has no free space to take.

**The pane.** The list is under the project box. Its header has the title,
the **Auto queue** switch, a checkbox with the role `switch`, and the
[[label-filter]] next to **Refresh**. The switch shows what the main process
last sent, so it turns once the change is saved, and an error saving it
shows on a line of its own under the header. Nothing in the pane scrolls
sideways: a long unbroken
word, in a title or in an error from `gh` such as a URL, wraps, so it never
pushes **Start** out of the pane. When Start queues an issue, its result
says so and gives the place instead of an error (#100): "Queued, 1st in
line. It starts when a place is free." Selecting an issue, by a click on its
row or Enter on its title, is on [[issue-view]].

**A pair is matched to its issue by its `issueKey`.** When an issue has
several pairs, the last one given wins. The service passes them newest last,
so a row shows the latest. A pair's `id` plays no part in grouping: it only
passes through to the row.

Each row also carries its issue's `author`, the login of who opened it, or
empty when GitHub gave none ([[forge]]), for auto queue.

There are two shapes of a pair. `PairOfIssue` is what the list is given.
`IssueRow['pair']` is the row's view of it: `id`, `status`, `error`,
`clarify` and `autoQueued` as given, `place` and `waitsFor` only while it
is queued, and
`stillOpenAfterMerge`, worked out from `mergedAt` and `now` (five minutes
after the merge, never for a team that clarifies, see [[merging]]).
`queuedAt` is not on the row: it orders the Queued group's pairs that wait
for their blockers.

In the tests each shape has one builder, and a test passes only the fields it
is about: `pairOf` in `issue-list.test.ts` for `PairOfIssue` (#247, below),
and `rowPair(fields)` in `test/helpers/issues.ts` for the row's view, a
running `pair-1` with every other field null or false, which
`issue-list.test.ts` and `label-filter.test.ts` both use.

## Decisions

- 2026-12-15 (#241): each group is sorted by issue number, lowest first.
  Issues are filed in the order they are built, so the next one to start is
  at the top, and an issue does not move when an agent comments on it or its
  labels change.
- 2026-12-15 (#247): the tests build every `PairOfIssue` with the one builder
  `pairOf(number, fields)`, next to `issue()`: a running pair with id
  `pair-<number>` on `o/app#<number>`, with `fields` laid over it, so a field
  added to `PairOfIssue` is added in one place. Before, #117 and #206 each had
  to edit every copy. Ruled out: keeping the old ids that did not match their
  issue (`pair-2` on `o/app#1`) with an override, which would say nothing.
- 2026-12-15 (#281): the tests build every row's view of a pair with the one
  builder `rowPair`, in `test/helpers/` since two test files use it, so a
  field added to `IssueRow['pair']` is added once; #206 had to add `clarify`
  to three copies. Ruled out: one builder for both shapes, since
  `PairOfIssue` is another type that changes for other reasons; and keeping
  `id: 'pair-2'` on the queued pair of the `filterIssues` tests as an
  override, since `filterIssues` reads no pair.
- 2026-12-15 (#310): only the first start on a line pushes right, by one
  rule, `.issue-start ~ .issue-start { margin-left: 0 }`. With two automatic
  margins on one flex line, the free space was split between them, so on a
  row with a short title half of it went between Start and Clarify. The rule
  holds on any line where starts sit together, and leaves a lone Clarify
  pushing right. Ruled out: a wrapper around the row's buttons, or a class of
  its own for Clarify, either of which changes the markup for what one rule
  does.
- 2026-12-17 (#379): the five groups are named once, as `ISSUE_GROUPS` in
  `src/shared/issues.ts`, with one reader `issueRows` of every row, since five
  places each spelled them out and had to change together when `queued` came
  (#100). `issuesForPairs` takes the existing `IssueGroups` type instead of its
  own spelled-out shape. Ruled out: changing the `Object.fromEntries(...) as
  IssueGroups` in `issue-list.ts`, which the issue did not ask for.

## Gotchas

- **A new group is added in one place:** `ISSUE_GROUPS` in
  `src/shared/issues.ts`, plus the field on `IssueListView`. Then the types
  ask for the places that treat each group differently: `GROUP_TITLES` in
  `IssueParts.tsx` (a `Record<IssueGroupName, string>`) and the return of
  `filterIssues` in `label-filter.ts`. Do not spell the groups out again in a
  list or a spread: that is what a group missed by the label filter (its
  labels not counted) or by `issuesForPairs` (its issues not startable) came
  from.
- `hiddenLabels` hides an issue from pairs too, unlike the [[label-filter]]:
  Start is refused with "... is not in the issue list. Refresh it and try
  again.", and a running pair's Blockers gate stays closed ([[merge-gates]]).
- A hidden label is matched exactly, case and all (`groupIssues`,
  `externalBlockers`), as auto queue's leave-alone labels are. Only a
  label's colour ignores case ([[label-colours]]).
- A Blocked row whose issue also has an open pull request still offers Start
  anyway and Start when unblocked. Both are refused with "An open pull request
  already closes owner/name#N."
- In a test, a pair's `id` can be anything: `groupIssues` only passes it
  through, `clarifyAction` reads only the status and `filterIssues` reads no
  pair. But a `PairOfIssue`'s `issueKey` must name an issue in the test's
  repos, or the pair shows on no row.
- `clarifyAction` and `filterIssues` take the row's view of a pair, so their
  tests use `rowPair`, not `pairOf`. Its default is running: a queued pair as
  the app builds one also has a `place` or `waitsFor`.
- A new button on a row's first line must not push right on its own with
  `margin-left: auto`: two automatic margins on one line split its free
  space, as in #310. Give it the class `issue-start`, so only the first start
  pushes right.

## Known debt

- 2026-12-17 (#444): `IssuesPane.tsx` imports from `../../../shared/issues`
  twice, once for values and once for types, where `label-filter.ts` merges
  them with inline `type`. Taste only.
- 2026-12-17 (#444): `src/shared/issues.test.ts` builds partial rows with
  `as IssueRow`. Fine for a test of order.
- 2026-12-15 (#277): the test's builder `pairOf` has the same name as the map
  `pairOf` inside `groupIssues`. They are in different modules, so nothing
  clashes, and the issue chose the name.
- 2026-12-15 (#277): in the #206 planner test of `groupIssues`, the second
  `groupIssues(...)` call takes seven lines after Prettier, where it took one.
  This is taste.
