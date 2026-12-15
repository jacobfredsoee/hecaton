---
title: Label filter
summary: How the Filter control narrows a project's issue list by label, which groups it never touches, where the filter is kept, and how it differs from the labels a project hides.
updated: 2026-12-15
---

## What it does

A **Filter** control next to **Refresh** narrows the [[issue-list]] by label
(#76). It lists every label on the project's listed open issues, by name, with
how many issues carry it. Each label is off, **Only** or **Hide**. It narrows
only what the window shows: pairs, their gates and auto-merge always see every
issue.

## Where the code is

- `src/main/forge/label-filter.ts`: `passesLabelFilter`, the rule;
  `labelState`, which reads one label's state, and `setLabelState`, which sets
  it; `filterIssues`, which narrows the groups and counts the labels;
  `MAX_FILTER_LABELS` and `EMPTY_LABEL_FILTER`.
- `src/main/forge/issue-list.ts`: `IssueListService.view()` applies the
  filter to the groups before they go to the window. `groups()` is before the
  filter, and is what pairs read.
- `src/shared/issues.ts`: `LabelFilter`.
- `src/renderer/src/issues/LabelFilter.tsx`: the control and the chips.
- IPC: `issues.setLabel`, `issues.clearFilter`.
- Tests: `src/main/forge/label-filter.test.ts` and `e2e/label-filter.spec.ts`.

## How it works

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
  `projects.json` ([[data-on-disk]]), so it is kept across restarts, and
  applies it before the list reaches the window. The window sends one label
  at a time with `issues.setLabel`, or `issues.clearFilter` for **Clear**.
  The filter holds at most 100 labels.
- A selected issue stays shown in the issue view whatever the filter says:
  `issues.get` reads the list before the filter ([[issue-list]]).
- `hiddenLabels` ([[project-settings]]) comes first: issues it hides never
  reach the list, and their labels are not counted or offered.
- Label names are text from GitHub. They are shown as text and never reach a
  command ([[security]]). A label's pill has the same colour as in the list
  ([`docs/design.md`](../design.md#16-the-window), section 16, until #274
  moves it).

## Decisions

Nothing yet.

## Gotchas

- The filter and `hiddenLabels` are not the same: the filter only narrows the
  window, but `hiddenLabels` hides an issue from pairs too ([[issue-list]],
  Gotchas).
- `filterIssues` takes the groups with the row's view of a pair and reads no
  pair, so its tests build pairs with `rowPair` ([[issue-list]]).

## Known debt

- 2026-12-15 (#312): the top comment of `src/main/forge/label-filter.ts`
  points at `docs/wiki/issue-list.md`, which had the filter until this page
  was split from it. That page links here, so the pointer still leads to it;
  point it here when the file is next changed.
