---
title: Issue list
summary: How a project's open issues are grouped, and how a pair is matched to its issue's row.
updated: 2026-12-15
---

## What it does

The issue list shows the open issues of every repo in a project, in five
groups: Running, Queued, Ready, Blocked and Has open PR. An issue that has a
pair shows it on its row. The rule of each group, Clarify, "Blocked by",
filtering by label and selecting an issue are in section 8 of
[`docs/design.md`](../design.md#8-issues-and-blocked-by) until they move here
(#266).

## Where the code is

- `src/main/forge/issue-list.ts`: `PairOfIssue`, a pair as the list needs it;
  `groupIssues`, which groups the issues; `clarifyAction`; and
  `IssueListService`, which fetches through the `Forge`, groups and refreshes.
- `src/main/index.ts`: builds each `PairOfIssue` from the project's pairs, for
  the service's `pairs` option.
- `src/shared/issues.ts`: what the window gets, such as `IssueRow`,
  `IssueListView` and `IssueKey`.
- `src/main/forge/blocked-by.ts` parses "Blocked by" lines;
  `src/main/forge/label-filter.ts` is the label filter (#76).
- Tests: `src/main/forge/issue-list.test.ts` and `label-filter.test.ts`.

## How it works

- `groupIssues(repos, hiddenLabels, external, pairs, now)` is a pure function:
  it takes the fetched issues, pull requests and pairs and returns the groups,
  so it is tested without Electron.
- **A pair is matched to its issue by its `issueKey`.** When an issue has
  several pairs, the last one given wins. The service passes them newest last,
  so a row shows the latest. A pair's `id` plays no part in grouping: it only
  passes through to the row.
- There are two shapes of a pair. `PairOfIssue` is what the list is given.
  `IssueRow['pair']` is the row's view of it: `id`, `status`, `error` and
  `clarify` as given, `place` and `waitsFor` only while it is queued, and
  `stillOpenAfterMerge`, worked out from `mergedAt` and `now` (five minutes
  after the merge, never for a team that clarifies). `queuedAt` is not on the
  row: it orders the Queued group's pairs that wait for their blockers.
- In `issue-list.test.ts`, every `PairOfIssue` comes from one builder,
  `pairOf(number, fields)`: a running pair with id `pair-<number>` on
  `o/app#<number>`, with `fields` laid over it. A test passes only the fields
  it is about.

## Decisions

- 2026-12-15 (#247): the tests build every `PairOfIssue` with the one builder
  `pairOf`, next to `issue()`, so a field added to `PairOfIssue` is added in
  one place. Before, #117 and #206 each had to edit every copy. The builder's
  ids follow the issue number, since no test reads an id. Ruled out: keeping
  the old ids that did not match their issue (`pair-2` on `o/app#1`) with an
  override, which would say nothing.

## Gotchas

- In a test, a pair's `id` can be anything, but its `issueKey` must name an
  issue in the test's repos, or the pair shows on no row.
- The `pair()` in the `clarifyAction` tests builds the row's view of a pair,
  not a `PairOfIssue`, so it does not use `pairOf`.

## Known debt

- 2026-12-15 (#277): the test's builder `pairOf` has the same name as the map
  `pairOf` inside `groupIssues`. They are in different modules, so nothing
  clashes, and the issue chose the name.
- 2026-12-15 (#277): in the #206 planner test of `groupIssues`, the second
  `groupIssues(...)` call takes seven lines after Prettier, where it took one.
  This is taste.
- 2026-12-15 (#277): the row's view of a pair is written out field by field in
  three tests: the `pair()` of the `clarifyAction` tests in
  `issue-list.test.ts`, and twice in `label-filter.test.ts`. Filed as #281.
