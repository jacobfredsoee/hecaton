---
title: Open agents, on a project's tab
summary: The small, still icon on a project's tab while it has one or more open agents, a running team's or any from the agent bar: which agents count as open, its words, and how the main process works it out for every project.
updated: 2026-12-21
---

## What it does

A project's tab ([[project-tabs]]) shows a small, still terminal prompt,
`>_`, while the project has one or more open agents ([[glossary]]), so you
see which projects have agents whose sessions run without opening each
(#82, #495, #502). A tab that is not selected shows it too. With no open
agent the tab shows nothing.

## Where the code is

- `src/main/projects/activity.ts`: `projectActivity`, pure, a project's
  agents view in, its open agents and words out; `NOT_OPEN`, the four states
  of a team agent whose session does not run; `activityLabel`, the words;
  and `ActivityService`, which keeps every project's open agents and sends
  them only when they change.
- `src/shared/activity.ts`: `ProjectActivity` (`projectId`, `open` and
  `label`) and `ActivityView`.
- `src/main/index.ts`: the `ActivityService` it builds, whose `collect`
  takes `AgentService.view` of every project, and `updateBadges`, which
  updates it together with what needs you ([[notifications]]).
- `src/renderer/src/projects/ProjectTabs.tsx`: `ActivityIcon`, the `>_` as
  one SVG path, drawn only when `open` is above 0. `useActivity.ts` follows
  the view ([[architecture]]). `src/renderer/src/styles.css`:
  `.activity-icon`.
- IPC: `activity.list` and the event `activity.changed`.
- Tests: `src/main/projects/activity.test.ts`, and end to end
  `e2e/activity.spec.ts`: a running team on a tab that is not selected, its
  count going up as the reviewer starts and holding while every agent waits
  (#82, #502), and an idle chat that shows the icon until it is stopped
  (#495).

## How it works

- **An open agent** is one whose session runs, whatever it is doing:
  - every agent in the agents pane's top list, `AgentsView.agents`: a chat,
    talk or role agent from the agent bar, idle, working, at a permission
    prompt or starting ([[agents-pane]]). One under Done, whose session
    stopped, does not count ([[chats-and-talks]]).
  - every agent of a team that is starting or running (`isActive`), unless
    its state is in `NOT_OPEN`: `stopped`, `vanished` (session gone),
    `not-started` or `failed`. Every other `AgentState` is a session that
    runs: `working`, `waiting`, `needs-you`, `asked`, `passed-on`,
    `permission-prompt`, `idle`, and the approved and merge states
    `approved`, `ready-to-merge`, `merging` and `merged` ([[badges]]).
    `agentState` in `src/main/pairs/describe.ts` gives an agent its state
    from its session first ([[agent-session-state]]).
  - A merged, done, stopped or failed team counts nothing, even with a busy
    session.
- **The icon** is `>_`, two thin open strokes, 12 px, in the muted text
  colour, and it never moves. It sits before the count of what needs you
  ([[notifications]]), which stays the more noticeable of the two: a filled
  red pill with a number against a small grey mark with none, so they differ
  in shape, not only in colour. It has no circle or arc, so it looks like
  neither a spinner nor a progress mark.
- **Its words**, its text alternative and tooltip, say how many agents are
  open: "1 agent open", "3 agents open". Empty with none.
- **Worked out in the main process,** for every project, not only the
  selected one, from the same agents views as what needs you, whenever those
  change and every five seconds (`updateBadges`). `ActivityService` sends
  the view only when it changes, so a working agent that starts to wait,
  still open, sends nothing. The window only draws it.

## Decisions

- 2026-12-21 (#502): a small, still icon, `>_`, in place of the ring that
  turned while an agent worked and stood still while all of them waited
  (#82, #495), and words that count open agents, "1 agent open", in place
  of #495's counts of teams, sessions and working agents. Jacob wanted "some
  small icon in place of the spinning circle that shows projects with 1 or
  more open agents". A terminal prompt, since each open agent is a session
  in a terminal in the app. `ProjectActivity` holds one count, `open`, and
  `activityLabel` takes it alone; `ActivityState`, the `pairs`, `sessions`
  and `working` counts, `data-state`, and the ring's animation with its
  reduce-motion rule went with the ring. Ruled out: a person shape, which at
  12 px is a circle over an arc and reads like the old ring; and a dot,
  which is round like the needs pill and is VS Code's "unsaved" mark on a
  tab.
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
  since `projectActivity` reads no badge from the top list.
- An end-to-end step that waits for the icon of a project that is not
  selected cannot wait on that project's agents pane, which is not on
  screen. It can wait on the tab's count of what needs you instead:
  `updateBadges` updates the count and the icon together, so once the count
  shows, the icon has caught up (`e2e/activity.spec.ts`, #502).
- The `@keyframes activity-turn` in `styles.css` are not this icon's: they
  took their name from the tab's old ring, and the agent bar's busy emblem
  ring is now their only user ([[icons-and-emblems]]).

## Known debt

- 2026-12-21 (#499): `activityLabel` says a count and its noun with the same
  expression as `slots.ts`, `builtin.ts`, `projectBoxText.ts` and
  `team-status.ts`: #498 (`tech-debt`) is for one `counted` helper in
  `src/shared/`.
- 2026-12-21 (#504): in `ProjectTabs`, the variable `running` holds a
  project's open agents (`running.open`); `open` or `activity` would be a
  truer name.
- 2026-12-21 (#504): in `src/main/projects/activity.ts`, the comments on
  `ActivityServiceOptions.onChange` ("Some project's activity changed") and
  on `ActivityService.update` ("Looks again at what runs in every project")
  keep the old wording.
- 2026-12-21 (#504): in `src/main/projects/activity.test.ts`, the `pair()`
  helper gives every agent after the second the id `agent-1`, so its
  11-agent team has nine agents with one id. The count reads no id, so the
  test passes, but a later test that reads ids would be misled.
