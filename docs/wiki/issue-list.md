---
title: Issue list
summary: How a project's open issues are grouped and sorted, Clarify on a row, the label filter, selecting an issue, and how a pair is matched to its issue's row.
updated: 2026-12-15
---

## What it does

The issue list shows the open issues of every repo in a project, in five
groups: Running, Queued, Ready, Blocked and Has open PR. In a project with
more than one repo, each row is tagged with its repo's name. An issue that has
a pair shows it on its row.

Issues with a label the project hides (`hiddenLabels`) are left out. No label
is hidden by default ([[project-settings]]), so an issue labelled
`needs:jacob` is listed in the group its state puts it in, with its labels
shown like any other, and you can ask an agent (with "New agent") to work out
what it needs from you. The app reads no meaning into labels: only the colour
of a label's pill depends on its name (design section 16, #125).

A row can be started, clarified, filtered out by label and selected. Its
"Blocked by" lines and **Start when unblocked** are on [[blocked-by]]. The
right pane around the list, and when the list is fetched, are in design
section 16 until #275 moves them here.

## Where the code is

- `src/main/forge/issue-list.ts`: `PairOfIssue`, a pair as the list needs it;
  `groupIssues`, which groups and sorts the issues; `clarifyAction`; and
  `IssueListService`, which fetches through the `Forge`, groups and
  refreshes. Its `groups()` is before the label filter, and is what pairs
  read; `view()` is filtered and goes to the window; `detail()` answers
  `issues.get`.
- `src/main/forge/label-filter.ts`: `passesLabelFilter`, the rule;
  `setLabelState`, which sets one label; `filterIssues`, which narrows the
  groups; `MAX_FILTER_LABELS`.
- `src/main/index.ts`: builds each `PairOfIssue` from the project's pairs, for
  the service's `pairs` option, and gives pairs the unfiltered groups.
- `src/shared/issues.ts`: what the window gets, such as `IssueRow`,
  `IssueListView`, `IssueDetail`, `LabelFilter` and `IssueKey`.
- `src/renderer/src/issues/`: `IssuesPane.tsx` draws the groups;
  `IssueParts.tsx` the row's parts, with `CLARIFY_TIP`, `ClarifyAction`,
  `ClarifyNote` and `StartAction`; `LabelFilter.tsx` the filter;
  `IssueView.tsx` the selected issue. `src/renderer/src/selection.ts` keeps
  the selected issue per project.
- IPC: `issues.list`, `issues.get`, `issues.refresh`, `issues.setLabel`,
  `issues.clearFilter`, `pairs.clarify`, and the event `issues.changed`.
- Tests: `src/main/forge/issue-list.test.ts` and `label-filter.test.ts`, and
  `e2e/issues.spec.ts`, `issue-view.spec.ts`, `label-filter.spec.ts` and
  `clarify.spec.ts`. `test/helpers/issues.ts` holds `rowPair`, which both
  unit test files use.

## How it works

**The groups.** `groupIssues(repos, hiddenLabels, external, pairs, now)` is a
pure function: it takes the fetched issues, pull requests and pairs and
returns the groups, so it is tested without Electron.

| Group | Rule |
| --- | --- |
| Running | A pair is starting or running on the issue. A team that clarifies it (#206) says "Clarifying" where a pair says "Running". |
| Queued | A pair waits its turn for it (#100), with its place in line ("1st in line"), the next one first. Then the pairs waiting for their blockers (#117), with "waits for #111, #103" (their open blockers) instead of a place. |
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
of one planner on the issue (design section 11), and the button says
"Clarifying" while it starts. Whether a row has it comes from the main process
with the row (`clarify`, from the pure `clarifyAction`):

- none when no role at the before step is on;
- disabled while a team is starting or running on the issue ("A team is
  working on this issue.") or it is queued ("This issue is queued. Remove it
  from the queue first.").

A row shows Clarify only while it can be used, so a row under Running or
Queued has none. The issue view keeps it, disabled, with "Clarify: " and the
reason under its actions.

**Filtering by label (#76).** A **Filter** control next to **Refresh** narrows
the list. It lists every label on the project's listed open issues, by name,
with how many issues carry it. Each label is off, **Only** or **Hide**.

- The rule: an issue is shown when it carries every "only" label and none of
  the "hide" labels. Names match exactly. `passesLabelFilter` decides.
- The Running and Queued groups are never filtered: the issue of a pair,
  running or waiting its turn, stays in view whatever the filter says.
- Group headings count what is shown. While the filter holds a label, a line
  says how many issues it leaves out: "The filter leaves out 3 issues."
- The active filter is always in view, also with the control closed: a chip
  per label ("only priority:must", "hide blocked"), each removable, and
  **Clear**. A label that no open issue carries any more stays among the
  chips, and in the control with 0, so it can be removed.
- The filter is per project. The main process stores it with the project in
  `projects.json`, so it is kept across restarts, and applies it before the
  list reaches the window. The window sends one label at a time with
  `issues.setLabel`, or `issues.clearFilter` for **Clear**. The filter holds
  at most 100 labels.
- It only narrows what the window shows. Pairs, their gates and auto-merge
  always see every issue.
- `hiddenLabels` comes first: issues it hides never reach the list, and their
  labels are not counted or offered.
- Label names are text from GitHub. They are shown as text and never reach a
  command.

**Selecting an issue (#85).** Clicking an issue's row, or Enter on its title,
selects it and shows it in the middle of the window instead of opening GitHub
(the issue view, design section 16). The selected row is marked. The title is
a button, not a link: **Open on GitHub** is in the view. The selection is kept
per project while the app runs, not across restarts.

- The main process sends the selected issue when the window asks
  (`issues.get`): its row, its group and its description. It reads them from
  the last fetch, before the label filter, so a selected issue stays shown
  whatever the filter says.
- The window asks again each time the list changes, so a refresh that changes
  the issue changes the view. It keeps no copy of a description beyond the one
  it shows: descriptions are not sent with the list.
- An issue missing from its repo's complete list is no longer open: the view
  says "This issue is no longer open." A list is complete when its last fetch
  worked and returned fewer than 500 issues. An issue missing for another
  reason, such as a label the project hides or a list that may be cut off,
  gets "This issue is no longer in the issue list." Either way the view keeps
  the link, and the title if it showed the issue open before.
- A long unbroken word in a title wraps, so it never pushes **Start** out of
  the pane or gives the list a sideways scrollbar.

**A pair is matched to its issue by its `issueKey`.** When an issue has
several pairs, the last one given wins. The service passes them newest last,
so a row shows the latest. A pair's `id` plays no part in grouping: it only
passes through to the row.

There are two shapes of a pair. `PairOfIssue` is what the list is given.
`IssueRow['pair']` is the row's view of it: `id`, `status`, `error` and
`clarify` as given, `place` and `waitsFor` only while it is queued, and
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

## Gotchas

- `hiddenLabels` hides an issue from pairs too, unlike the label filter: Start
  is refused with "... is not in the issue list. Refresh it and try again.",
  and a running pair's Blockers gate stays closed ([[merge-gates]]).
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

## Known debt

- 2026-12-15 (#277): the test's builder `pairOf` has the same name as the map
  `pairOf` inside `groupIssues`. They are in different modules, so nothing
  clashes, and the issue chose the name.
- 2026-12-15 (#277): in the #206 planner test of `groupIssues`, the second
  `groupIssues(...)` call takes seven lines after Prettier, where it took one.
  This is taste.
