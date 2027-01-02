---
title: The issue view
summary: How selecting an issue shows it in the middle of the window, what the view shows and how its description is drawn, its actions with Clarify and Talk about it or Open talk, how a refused or failed start is said, and what is selected in the middle of each project, kept per project while the app runs.
updated: 2027-01-02
---

## What it does

Selecting an issue in the list ([[issue-list]]) shows it in the middle of the
window, in place of a terminal (#85), instead of opening GitHub. It is for
reading: the description is enough, and everything else stays one link away
on GitHub. From the view you can start the issue, clarify it or talk about
it, open it on GitHub, or close the view and go back to the terminal shown
before.

What is selected in the middle, an issue or a terminal, is kept per project
while the app runs (#189): switching to a project shows what was selected
there last.

## Where the code is

- `src/renderer/src/issues/IssueView.tsx`: `IssueView`, `useIssueDetail`,
  `TalkAction`, `IssueTalk` and `OpenIssue`. `IssueParts.tsx`: the actions
  it shares with a row, `useIssueStart`, `StartAction`, `StartError`,
  `ClarifyAction`, `ClarifyNote` and `IssueBlockers`, and `GROUP_TITLES`.
- `src/renderer/src/issues/markdown.tsx`: `Markdown`, `parseMarkdown` and
  `isWebLink`, which draw the description.
- `src/renderer/src/terminals/TerminalPane.tsx`: shows the view in place of
  the terminal, from its `issue` prop.
- `src/renderer/src/selection.ts`: `PerProject`, `withChoice`, `Selection`
  and `NO_PROJECT`. `src/renderer/src/App.tsx`: the `selections` and
  `issueSelections` it keeps, and `select` and `selectIssue`.
- `src/main/forge/issue-list.ts`: `IssueListService.detail`, which answers
  `issues.get`, and `clarifyAction`. `src/shared/issues.ts`: `IssueDetail`.
- `src/renderer/src/styles.css`: `.issue-view`, `.issue-view-actions` and
  `.markdown`.
- IPC: `issues.get`, `pairs.start`, `pairs.clarify`, `agents.talk` and
  `agents.resume`.
- Tests: `markdown.test.tsx`, `src/renderer/src/selection.test.ts` and
  `src/main/forge/issue-list.test.ts`; end to end, `issue-view.spec.ts`,
  `talk.spec.ts`, `clarify.spec.ts` and `project-selection.spec.ts`.

## How it works

**Selecting an issue (#85).** Clicking an issue's row, or Enter on its
title, selects it. The selected row is marked. The title is a button, not a
link: **Open on GitHub** is in the view.

- The main process sends the selected issue when the window asks
  (`issues.get`): its row, its group and its description. It reads them from
  the last fetch, before the label filter, so a selected issue stays shown
  whatever the [[label-filter]] says.
- The window asks again each time the list changes, so a refresh that
  changes the issue changes the view. It keeps no copy of a description
  beyond the one it shows: descriptions are not sent with the list.
- An issue missing from its repo's complete list is no longer open: the view
  says "This issue is no longer open." A list is complete when its last fetch
  worked and returned fewer than 500 issues. An issue missing for another
  reason, such as a label the project hides or a list that may be cut off,
  gets "This issue is no longer in the issue list." Either way the view keeps
  the link, and the title if it showed the issue open before.
  `IssueListService.detail` answers `state: 'closed'` for the first and
  `'not-listed'` for the second, and auto queue reads it the same way to
  forget a closed issue ([[auto-queue]]).

**What it shows.** The number and title, the repo as `owner/name` when the
project has several, the labels, the group (Running, Queued, Ready, Blocked
or Has open PR) with the blockers and the pull request if any, and the
description. The description is drawn from GitHub-flavoured Markdown:
headings, lists, task lists (shown, not clickable), tables, code blocks,
quotes and links. It is text from GitHub and is not trusted ([[security]]).

**Its actions.**

- The same **Start**, or **Start anyway** and **Start when unblocked** with
  why it cannot be used, as on the row ([[issue-list]], [[blocked-by]]).
  Start selects no agent, so the issue stays shown; Clarify selects its
  planner (below).
- **Talk about it**, or **Clarify** in its place (below).
- **Open on GitHub**, which opens the system browser like every other link.
- **Close**, which goes back to the terminal shown before.

**A refused or failed start.** Under the start buttons, on the row and in
the view, `StartError` says one thing, the first that holds:

- the issue's place in line, or the blockers it waits for, when the last
  press queued it ([[issue-list]], [[blocked-by]]);
- why the last press was refused, which `useIssueStart` keeps in the window
  as `refusal` until the next press;
- when the issue's team failed, its record's error, as "Could not start:
  <error>".

A press whose team was made and then failed, such as one Claude Code would
not start in its base folder ([[untrusted-folder]]), has its team's `pairId`
in the answer of `pairs.start` or `pairs.clarify`. It keeps no `refusal`,
so the issue shows the team's record, which a new start's team replaces, as
after a reload (#618). A refusal before any team was made, such as an open
pull request that already closes the issue, stays the press's `refusal`.

**Clarify (#206)** takes the place of **Talk about it** on an open issue in
a project with a role at the before step on, the planner. One click starts a
team of one planner on the issue ([[teams]]), and its planner is selected,
so its terminal shows in place of the issue. In the view it stays, disabled,
while a team works on the issue or it is queued, with why under the actions:
"Clarify: A team is working on this issue." or "Clarify: This issue is
queued. Remove it from the queue first." A refused click says why where a
refused Start does. A double click on Clarify asks once, with `useOneAtATime`
([[window]], #394); Start is not guarded. On a row it shows only while it can be used
([[issue-list]]). With the planner off, **Talk about it** is back, and talks
already started stay in the agents pane.

**Talk about it (#123)** is there for an open issue in any group. One click
starts a talk ([[chats-and-talks]]): an agent that has read the issue and
talks it through with you, to refine it, split it, find out what is needed
from you on a `needs:human` issue, or just discuss it. It starts in the
project's base folder and is selected, so its terminal shows in place of the
issue, as after a start from the agent bar. While it starts the button is
busy and a second click does nothing; a failed start is said in the agents
pane, as for the agent bar.

- Once the issue has a talk that is not removed, the button reads **Open
  talk** and selects that talk instead, also once the issue is closed or no
  longer listed. A stopped one then shows its **Restart**, as stopped chats
  do. The window only asks; the main process decides whether to start one
  or open the one there is.
- Selecting the issue in the list still shows the issue, not the talk.

**Back to a terminal.** Selecting an agent, a development terminal, or a
notification for an agent shows its terminal again. Terminals keep running
and keep their output while an issue is shown: they stay in the page,
hidden ([[hidden-terminals]]).

**Per project (#189).** The selected issue is kept per project while the
app runs, not across restarts, and so is what is selected in the middle
instead: an agent, the trust terminal or a development terminal.

- Switching to a project shows what was selected there last. A project not
  visited yet shows nothing selected.
- Selecting in one project changes nothing in another: a chat that finishes
  starting after a switch is selected in the project it was started in, and
  a clicked notification selects its agent in its own project
  ([[notifications]]).
- Within a project, showing a terminal still closes the issue view.
- An agent restarted on another model is still followed to its new session
  ([[restart-on-model]]). A selected agent or development terminal that is
  gone shows nothing selected.
- With no project, a development terminal can still be selected; the window
  keeps that one apart from every project's (`NO_PROJECT`).
- The pure `withChoice` sets or clears one project's choice and leaves the
  others, for both selections.

## Decisions

- 2026-12-12 (#85): the view is for reading. Ruled out: comments,
  reactions and the timeline; editing the issue, its labels or its state;
  and turning `#12` in the text into a link to that issue inside the app.
- 2026-12-14 (#189): what is selected in the middle is kept per project,
  while the app runs and not across restarts, as the selected issue is.
  Ruled out: one selection for the whole window, which named a session in
  the project where it was chosen, so after a switch, and back, the middle
  showed nothing and the chat had to be picked again.
- 2027-01-02 (#618): a failed start's answer carries its team's `pairId`,
  and the issue then says why from the team's record, not from the answer.
  A retry from the trust terminal starts a new team, which replaces the
  record, while the answer's text would stay until the next press. Ruled
  out: clearing the refusal in a React effect when the row's team changes,
  where what shows would depend on whether the IPC reply or the issues
  event arrives first.

## Gotchas

- With the planner on, the view has **Clarify** and no **Open talk**, even
  for an issue that already has a talk. The talk is still in the agents pane.
- The selection lives only in the window's state: a reload of the window or
  a restart of the app forgets it ([[restart-and-reload]]).

## Known debt

Nothing yet.
