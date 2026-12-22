---
title: Open agents, on a project's tab
summary: The mark on a project's tab while it has one or more open agents, a running team's or any from the agent bar: a turning ring while one works, a smaller, still dot while none does, which agents count as open and as working, its words, and how the main process works it out for every project.
updated: 2026-12-22
---

## What it does

A project's tab ([[project-tabs]]) shows a small mark while the project has
one or more open agents ([[glossary]]), so you see which projects have
agents whose sessions run, and whether any of them is at work, without
opening each (#82, #495, #502, #510). A tab that is not selected shows it
too.

- **Working:** while at least one open agent works, a small ring that turns
  slowly.
- **Open, all idle:** while the project has open agents and none of them
  works, a smaller, still dot.
- **No open agent:** nothing.

## Where the code is

- `src/main/projects/activity.ts`: `projectActivity`, pure, a project's
  agents view in, its open and working agents and words out; `NOT_OPEN`,
  the four states of a team agent whose session does not run;
  `activityLabel`, the words, with `counted` ([[architecture]]); and
  `ActivityService`, which keeps every project's activity and sends it only
  when it changes.
- `src/shared/activity.ts`: `ProjectActivity` (`projectId`, `open`,
  `working` and `label`) and `ActivityView`.
- `src/main/index.ts`: the `ActivityService` it builds, whose `collect`
  takes `AgentService.view` of every project, and `updateBadges`, which
  updates it together with what needs you ([[notifications]]).
- `src/renderer/src/projects/ProjectTabs.tsx`: `ActivityIcon`, the mark, one
  SVG that holds the ring (a circle `.activity-track` and a path
  `.activity-arc`) or the dot (a circle `.activity-dot`), with `data-state`.
  It is drawn only when `open` is above 0. `useActivity.ts` follows the view
  ([[architecture]]). `src/renderer/src/styles.css`: `.activity-icon`, its
  `[data-state='working']` animation and the reduce-motion rule.
- IPC: `activity.list` and the event `activity.changed`.
- Tests: `src/main/projects/activity.test.ts`, and end to end
  `e2e/activity.spec.ts`, both on a tab that is not selected. A running
  team: the ring and its turn while the worker works, standing still with
  reduce motion and turning again after, "1 agent open, 1 working" and then
  "2 agents open, 1 working" as the reviewer starts, the still dot with
  "2 agents open" while both wait, the count of what needs you next to the
  dot, and the mark gone on the merge. An idle chat: the still dot with
  "1 agent open", gone once the chat is stopped (#495, #510).

## How it works

- **An open agent** is one whose session runs, whatever it is doing:
  - every agent in the agents pane's top list, `AgentsView.agents`: a chat,
    talk, explainer or role agent from the agent bar, idle, working, at a
    permission prompt or starting ([[agents-pane]]). One under Done, whose
    session stopped, does not count ([[chats-and-talks]]).
  - every agent of a team that is starting or running (`isActive`), unless
    its state is in `NOT_OPEN`: `stopped`, `vanished` (session gone),
    `not-started` or `failed`. Every other `AgentState` is a session that
    runs: `working`, `interrupted` (#518), `waiting`, `needs-you`, `asked`,
    `passed-on`, `permission-prompt`, `idle`, and the approved and merge states
    `approved`, `ready-to-merge`, `merging` and `merged` ([[badges]]).
    `agentState` in `src/main/pairs/describe.ts` gives an agent its state
    from its session first ([[agent-session-state]]).
  - A merged, done, stopped or failed team counts nothing, even with a busy
    session.
- **A working agent** is an open agent at work: one from the agent bar
  whose badge is `working`, or a team agent whose state is `working`. One
  that is starting, waiting, idle, interrupted or at a permission prompt is
  open but not working. `working` is counted among the open agents only, so it is never
  more than `open`.
- **The mark** is one 12 px SVG in the muted text colour, `--text-muted`.
  `data-state` on it is `working` while `working` is above 0 and `idle`
  otherwise, named for the agents, not the shapes. The CSS keys the
  animation on it, and the end-to-end tests read it.
  - **The ring**, while `data-state` is `working`: a faint circle of
    radius 4.5, so 9 px across, its track at 0.35 opacity, with a stronger
    quarter arc over it, 1.5 px strokes. It turns once in 2.4 s with
    `@keyframes activity-turn`, and stands still with "reduce motion" on.
  - **The dot**, while it is `idle`: a filled circle of radius 3, 6 px
    across, with no stroke and no animation, in the same place in the same
    box, so the tab does not shift when one gives way to the other.
- **Telling it apart from the count of what needs you**, which sits after
  it: that is a filled red pill with a number, whose size is on
  [[notifications]]. The mark has no number and is muted, and the dot, 6 px
  against the pill's 16, is much smaller, so the count stays the more
  noticeable of the two.
- **Its words**, its text alternative and tooltip, say how many agents are
  open, and how many of them work when any does: "1 agent open",
  "3 agents open", "3 agents open, 1 working". Empty with none open.
- **Worked out in the main process,** for every project, not only the
  selected one, from the same agents views as what needs you, whenever those
  change and every five seconds (`updateBadges`). `ActivityService` sends
  the view only when it changes. A working agent that starts to wait sends
  it, since `working` goes down; one that goes from waiting to needing you
  sends nothing. The window only draws it.

## Decisions

- 2026-12-21 (#510): the turning ring back while an open agent works, and a
  smaller, still dot while the project has open agents and none of them
  works, in place of #502's still `>_` for any open agent. Jacob: "the
  active agent loading icon is now gone - can we get that back? While still
  keeping an icon for open chats, but all idle? Maybe just a dot a bit
  smaller than a loading circle". The ring is the one from before #502,
  brought back unchanged from `git show c12ee62^`; the `>_` as it was drawn
  is in `git show c12ee62:src/renderer/src/projects/ProjectTabs.tsx`.
  `ProjectActivity` has its `working` count again, and `data-state`, the
  ring's animation and its reduce-motion rule are back. This replaces #502's
  ruling against a dot, because Jacob asked for one: the dot is kept apart
  from the needs pill by its size, its muted colour and having no number,
  and the pull request's screenshots show it next to a pill. Ruled out: an
  end-to-end check that the dot is smaller than the pill, which would test
  font metrics more than the mark; and moving `@keyframes activity-turn`
  back beside the tab's ring, from beside the agent bar's busy emblem where
  #502 put them.
- 2026-12-21 (#510): `activityLabel` takes `{ open, working }` as one
  object, as it did before #502, so the two numbers cannot be swapped. The
  working count is a bare number after the open count, "1 working", as in
  the issue; `counted` names the open count only.
- 2026-12-21 (#502): words that count open agents, "1 agent open", in place
  of #495's counts of teams, sessions and working agents, since Jacob wanted
  the tab to show "projects with 1 or more open agents". `ActivityState`
  and the `pairs` and `sessions` counts went. Its still `>_` and its ruling
  against a dot were replaced by #510 (above).
- 2026-12-21 (#502): a team agent counts unless its state is in
  `NOT_OPEN`, a set of the four states whose session does not run, so a new
  `AgentState` counts as open until it is added there. `failed` is in it
  because the issue says so, although it comes from the agent's report and
  its session may still be listed. Ruled out: a list of the many states that
  count, which every new state would have to join.
- 2026-12-21 (#495): any open session from the agent bar shows on the tab,
  whatever its badge, idle ones too, not only one that works, as #82 had it:
  a project with three idle chats and no team looked the same as one with
  nothing open, and Jacob wants to see from the tabs which projects have an
  active session. Ruled out: a number drawn on the tab, left for an issue of
  its own if it is wanted.
- 2026-12-21 (#495): an open session from the agent bar is read from the top
  list, `AgentsView.agents.length`, not from a test of each badge:
  `agentGroup` already puts a session that runs, or one being restarted
  (badge `starting`), in the top list and a stopped one under Done, so no
  list of badges has to be kept in step. Ruled out: a filter on `stopped`,
  since nothing in the top list is ever stopped.

## Gotchas

- A unit test of a stopped chat puts it in the view's `stoppedAgents`, where
  the app lists it. A stopped chat in `agents` would be counted as open,
  since `projectActivity` reads no badge from the top list to count `open`.
- An end-to-end step that waits for the mark of a project that is not
  selected cannot wait on that project's agents pane, which is not on
  screen. It can wait on the mark's words, or on the tab's count of what
  needs you: `updateBadges` updates the count and the mark together, so once
  the count shows, the mark has caught up (`e2e/activity.spec.ts`, #502).
- The tab's ring shares `@keyframes activity-turn` with the agent bar's
  busy emblem ring, and they sit beside that ring in `styles.css`, not
  beside `.activity-icon` ([[icons-and-emblems]]).

## Known debt

- 2026-12-21 (#511): in `styles.css`, the comment "About 6 px across,
  against the ring's 9 px" sits on the `.activity-dot` rule, but the size
  comes from `r="3"` in `ActivityIcon` in `ProjectTabs.tsx`. Whoever changes
  one has to know to look at the other.
- 2026-12-21 (#504): in `ProjectTabs`, the variable `running` holds a
  project's activity (`running.open`); `open` or `activity` would be a
  truer name.
- 2026-12-21 (#504): in `src/main/projects/activity.ts`, the comment on
  `ActivityServiceOptions.onChange` ("Some project's activity changed")
  keeps the old wording.
- 2026-12-21 (#504): in `src/main/projects/activity.test.ts`, the `pair()`
  helper gives every agent after the second the id `agent-1`, so its
  11-agent team has nine agents with one id. The count reads no id, so the
  test passes, but a later test that reads ids would be misled.
