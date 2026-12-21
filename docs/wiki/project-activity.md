---
title: What runs, on a project's tab
summary: The ring on a project's tab while something runs in it, a running team or any open session from the agent bar: when it turns and when it stands still, its words, and how the main process works it out for every project.
updated: 2026-12-21
---

## What it does

A project's tab ([[project-tabs]]) shows a small ring while something runs
in it, so you see which projects have work under way, or a session open,
without opening each (#82, #495). A tab that is not selected shows it too.

## Where the code is

- `src/main/projects/activity.ts`: `projectActivity`, pure, a project's
  agents view in, its tab's state and words out; `activityLabel`, the words;
  and `ActivityService`, which keeps every project's activity and sends it
  only when it changes.
- `src/shared/activity.ts`: `ActivityState` (`none`, `waiting` or
  `working`), `ProjectActivity`, with its counts `pairs`, `sessions` and
  `working`, and `ActivityView`.
- `src/main/index.ts`: the `ActivityService` it builds, whose `collect`
  takes `AgentService.view` of every project, and `updateBadges`, which
  updates it together with what needs you ([[notifications]]).
- `src/renderer/src/projects/ProjectTabs.tsx`: `ActivityIcon`, the ring,
  drawn only when the state is not `none`. `useActivity.ts` follows the view
  ([[architecture]]). `src/renderer/src/styles.css`: `.activity-icon`, and
  `activity-turn` with its `prefers-reduced-motion` rule.
- IPC: `activity.list` and the event `activity.changed`.
- Tests: `src/main/projects/activity.test.ts`, and end to end
  `e2e/activity.spec.ts`: a running team on a tab that is not selected
  (#82), and an idle chat whose ring stands still until it is stopped
  (#495).

## How it works

- **What runs.** A project runs while it has a team that is starting or
  running (not merged, done, stopped or failed, `isActive`), or any open
  session from the agent bar ([[glossary]]): a chat, talk or role agent in
  the agents pane's top list, whatever its badge, so also one that is idle,
  at a permission prompt or starting ([[agents-pane]]). One under Done,
  whose session stopped, does not count ([[chats-and-talks]]).
- **The ring turns or stands still.** It turns slowly while at least one of
  the project's agents is working (`working`), a team's or one from the bar.
  It stands still while all of them wait (`waiting`): for checks, for a
  review, for you, as an idle chat does. With "reduce motion" on in the
  system settings it never turns.
- **Its words**, its text alternative and tooltip, count the running teams,
  then the open sessions, then the working agents, and say "all agents
  waiting" only when a team runs and no agent works:
  - "1 session open": one idle chat.
  - "2 sessions open, 1 agent working": two chats, one working.
  - "1 team running, 2 sessions open, all agents waiting".
  - "1 team running, 1 agent working": a team and no chat.
  - "2 teams running, 2 sessions open, 4 agents working": the working count
    holds the team agents and the sessions that work.
- **Next to the count of what needs you.** That count ([[notifications]])
  is the more noticeable of the two: a filled red pill with a number against
  a small grey ring with none, so they differ in shape, not only in colour.
- **Worked out in the main process,** for every project, not only the
  selected one, from the same agents views as what needs you, whenever those
  change and every five seconds (`updateBadges`). `ActivityService` sends
  the view only when it changes, and the window only draws it.

## Decisions

- 2026-12-21 (#495): the ring shows while any session from the agent bar is
  open, whatever its badge, not only while one works, as #82 had it: a
  project with three idle chats and no team looked the same as one with
  nothing open, and Jacob wants to see from the tabs which projects have an
  active session. An idle chat waits for you, so it gives the still ring, as
  a team whose agents all wait does. Ruled out: a mark for idle sessions
  that differs from the one for waiting teams, and a number drawn on the
  tab, both left for an issue of their own if they are wanted.
- 2026-12-21 (#495): an open session is read from the top list, `sessions`
  is `AgentsView.agents.length`, not from a test of each badge: `agentGroup`
  already puts a session that runs, or one being restarted (badge
  `starting`), in the top list and a stopped one under Done, so no list of
  badges has to be kept in step. Ruled out: a filter on `stopped`, since
  nothing in the top list is ever stopped.
- 2026-12-21 (#495): "all agents waiting" is said only when a team runs, so
  a project with only idle chats says "1 session open". `activityLabel`
  takes its three counts as one object, a `Pick` of `ProjectActivity`, so a
  call cannot swap them by position.

## Gotchas

- A unit test of a stopped chat puts it in the view's `stoppedAgents`, where
  the app lists it. A stopped chat in `agents` would be counted as open,
  since `projectActivity` reads no badge to count the open sessions.
- The comments at the top of `src/main/projects/activity.ts` and
  `src/shared/activity.ts`, and on `activity.list` in `src/shared/ipc.ts`,
  cite `docs/wiki/agents-pane.md`, which links here. Repoint them to this
  page with the next change to those files.

## Known debt

- 2026-12-21 (#499): `activityLabel` says a count and its noun three times,
  and the same expression is in `slots.ts`, `builtin.ts`,
  `projectBoxText.ts` and `team-status.ts`: #498 (`tech-debt`) is for one
  `counted` helper in `src/shared/`.
