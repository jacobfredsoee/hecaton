---
title: When the issue list is fetched
summary: When the app fetches a project's issue list from GitHub: the selected project while the window is focused, a project in the background with a running or queued team, on focus, and the fetches outside the minute's rule.
updated: 2026-12-20
---

## What it does

The app does not keep asking GitHub for an issue list while you are not
looking at it, but merges still happen on time (#63). The selected project's
list is fetched every minute while the window is focused. A project in the
background, or the selected one while the window is not focused, is fetched
once a minute only while a team runs or waits in it, since its Blockers gate
and auto-merge read the list ([[merge-gates]], [[merging]]). What the list
holds is on [[issue-list]].

## Where the code is

- `src/main/forge/refresh-policy.ts`: `issueRefreshDue`, with
  `IssueRefreshFacts`, `REFRESH_EVERY_MS` (60 seconds) and `FOCUS_GAP_MS`
  (15 seconds). Pure: the facts in, yes or no out.
- `src/main/index.ts`: `refreshIssuesIfDue` and `issuesFetchedAt`, the last
  fetch of each project; `reconcileAll`, which asks for every project on the
  reconciler's timer; the window's `focus` handler; and the fetch when a
  project is selected.
- `src/main/forge/issue-list.ts`: `IssueListService.refresh`, the fetch
  itself. `src/main/ipc/handlers.ts`: `issues.list` and `issues.refresh`.
- Tests: `src/main/forge/refresh-policy.test.ts`.

## How it works

**The rule.** `issueRefreshDue` decides from what asks (the minute's tick or
the window's focus), whether the window is focused, whether the project is
selected, whether a team runs or waits in it, and the last fetch:

- Selected, window focused: every 60 seconds.
- Not focused, or not selected: every 60 seconds only with a running or
  queued team; a queued team is checked against the list when its turn
  comes ([[queue]]). Otherwise not until the window is focused again.
- The window comes back into focus: the selected project, at least 15
  seconds after its last fetch.

The tick is the reconciler's timer, every ten seconds ([[reconciler]]), so a
minute's fetch comes 60 to 70 seconds after the last.

**Outside the rule.** A project's list is also fetched when it is selected,
when a rescan changes its repos or its hidden labels change, when the window
asks for a list not loaded yet, on **Refresh**, after a merge and when its
repo's default branch turns red or clears ([[merging]]), when a planner
reports `planned`, and when auto queue is turned on, from its switch or a
settings save. These do not go through `issueRefreshDue`.

**After a fetch.** With the project's auto queue on, every fetch, whatever
started it, ends with auto queue looking at the list. It has no timer of
its own, so it sees new issues only as often as this page's rules fetch
them ([[auto-queue]]).

## Decisions

- 2026-12-12 (#63): decided by Jacob, on a question raised in the review of
  #40: the selected project's list is fetched every minute only while the
  window is focused, and a project in the background only while a team
  needs its list, so merges stay on time. Ruled out: fetching the selected
  project every minute while you are not looking at it.

## Gotchas

- Only the minute's tick, the focus fetch and the fetch on selecting a
  project set the last fetch time. **Refresh** and a fetch after a merge do
  not, so they do not put off the next minute's fetch.
- No end-to-end test waits for the minute's fetch or the one on focus: the
  rule is tested only in `refresh-policy.test.ts`.

## Known debt

Nothing yet.
