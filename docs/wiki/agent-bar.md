---
title: The agent bar
summary: The bar under the project tabs that starts agents with one click: Generalist and every role the project has on, the built-in roles, then a line and the custom roles, the Model and Effort fields with no labels, starting, the choices it keeps per project and icon, its room and spacing, and the toggles at its right end.
updated: 2027-01-02
---

## What it does

The agent bar (#113) runs across the window under the project tabs
([[window]]). At its left is **Generalist**, then every role the project has
on (#201, decision 42, see [[decisions]]): the built-in roles, then a line,
then the custom roles, yours, project roles and role packs (#533, #600,
#610, [[role-packs]]). Each is an icon, its emblem with its name in it
([[icons-and-emblems]]), with a **Model** and an **Effort** field under it.
One click on an icon starts a fresh agent of that type or role in the
selected project, on what is chosen under it. Choosing starts nothing: it is
kept per project and icon (below).

The bar's right end holds the toggles for the whole app, always in view:
**Keep awake** ([[keep-awake]]), and under it the appearance switch, Light,
System or Dark ([[colours-and-themes]]).

## Where the code is

- `src/renderer/src/agents/AgentBar.tsx`: `AgentBar`, which builds a
  `BarColumn` for Generalist and for each role and draws the line before
  the first custom one (`firstCustom`), and `AgentColumn`, one icon with
  its two fields. `STARTS_ON` is the last line of Generalist's tooltip.
- `src/shared/agent-types.ts`: `AGENT_TYPES`, the one agent type, Generalist;
  `BarRole`, a role as the bar gets it, with `custom`; `ROLE_STARTS_ON` and
  `ROLE_CHOICE_EMPTY`, a role's tooltip lines; `AgentChoiceKey` and
  `roleChoiceKey`.
- `src/renderer/src/agents/useAgentStarter.ts`: `useAgentStarter`, which
  starts a chat (`agents.newChat`), a role's agent (`agents.newRole`) or a
  talk, one at a time with `useOneAtATime` ([[window]], #394). The trust
  row in the agents pane, Talk about it and Explain on a team
  (`startExplainer`, [[explainers]]) use it too.
- `src/main/projects/roles.ts`: `barRoles`, the roles in the bar ([[roles]]),
  each with `custom` from `isCustomRole` in `src/shared/projects.ts`
  ([[settings-roles]]).
- `src/main/projects/agent-choices.ts`: `agentChoice`, `agentChoices` and
  `withAgentChoice`. `ProjectStore.setAgentChoice` in
  `src/main/projects/store.ts` keeps them, through `projects.setAgentChoice`
  in `src/main/ipc/handlers.ts`.
- The fields: `ModelInput` and `EffortSelect` in `src/renderer/src/models/`
  ([[models-and-effort]]). The icons: `EmblemButton` ([[icons-and-emblems]]).
- `src/renderer/src/styles.css`: `.agent-bar`, `.agent-types`, `.agent-type`,
  `.agent-types-line` and `.bar-toggles`, with `--space-1` to `--space-4` and
  `--bar-icon-size`.
- Tests: `src/shared/agent-types.test.ts`,
  `src/main/projects/agent-choices.test.ts`, `store.test.ts`, `roles.test.ts`
  for the order, and
  `e2e/agent-bar.spec.ts` and `e2e/effort.spec.ts`.

## How it works

**Generalist (#139, #154)** starts a chat, a session with no role
([[chats-and-talks]]). Its tooltip says "Generalist", then "Starts a chat
with no role.", then "Starts on the model and effort chosen below." It is
the way to start a chat: the chat is listed and selected, as "Chat N" until
it names itself or you name it ([[chat-names]]). Under it, Default is your
Claude Code default.

**A role in the bar (#201)** is every role the project has on, in the order
of Settings > Roles ([[settings-roles]]): a project added before #326 has
Worker and Reviewer, a new one all five built-in roles. The built-in roles
come first, then the custom roles, every role that is not built in, behind
a line (#610): with a project role at the plan step on, the bar reads
Generalist, Taskmaster, Planner, Worker, Reviewer, Librarian, the line,
then the project role. Its icon is its large
emblem: a project role's own drawing ([[role-drawings]]), else the shared
one with its letter for a role of yours or a project role, with the role's
title as its name. Its tooltip is the title, the
description, then "Starts with no issue, on the model and effort chosen
below." It is the one way to start a role by hand. One click starts an agent
of the role with no issue, which is listed above the teams and selected, so
its terminal shows: what it is, how it is named and its brief are on
[[roles]] and [[briefs]]. It names itself from your first request, as a chat
does, with its role on the line under its name, though only a chat can be
renamed ([[chat-names]]). The librarian starts read-only, to answer
questions ([[librarian]]). Switching a role on or off, or adding or removing
its file, changes the bar within a few seconds; an agent that runs stays
listed when its role leaves the bar.

**The Model and Effort fields (#165)** have no labels. Empty, they say
"Default model" and "Default effort" in muted text, and a chosen value shows
as itself ("opus", "high") in normal text. How each field works, and why
the Effort field looks like the Model field (#179), is on
[[models-and-effort]].

- Each is still named "Model" or "Effort", for a screen reader and in its
  tooltip, and each column is a group named by its icon, "Worker", so a
  screen reader tells the columns' fields apart.
- Under a role, the tooltip says what empty means: "Empty: the project's
  setting for this role, then the role file, then your Claude Code default."
- Only the bar drops the labels: **Model and effort** on a running agent and
  the settings keep theirs.

**Starting.** While one starts, its icon is busy and no icon starts anything
until it is done; a double click starts one agent, as `useOneAtATime` guards ([[window]]). A folder Claude Code does
not trust yet is asked about in a terminal ([[untrusted-folder]]), and a failed or
refused start is said in the agents pane. With no project, every icon and
its fields are disabled, and the bar has Generalist alone.

**The choices (#113)** are not settings: the bar sets them, one icon at a
time, and they are kept per project in `projects.json` as `agentChoices`
([[data-on-disk]]): by key, a `model` and an `effort`, each left out for
Default. The keys are `general` for Generalist and `role:<name>` for a role
(#201), so no role can take Generalist's key. A role's choice is kept while
the role is off.

- A model is kept once it is a model name; a field with something else in it
  is marked and keeps nothing.
- A stored model that is not a model name, or an effort that is not one of
  the five, reads as Default (`agentChoice`), so a hand edit never sets the
  file aside. A key the app does not know is kept.

**Room in the bar (#141, #201).** Spacing is on a 4 px grid, `--space-1` to
`--space-4` in `styles.css`, and things that belong together sit closer than
things that do not. The bar and the Model field's list use the grid; the
rest of the stylesheet still writes its spacing in pixels.

- A column is as wide as its icon, `--bar-icon-size` (104 px), and its icon
  and two fields take its whole width, so their edges are in line
  ([[icons-and-emblems]]).
- In a column there are 8 px from the icon to its fields and 4 px between
  the two fields, which are 18 px tall.
- The bar has 8 px of padding above and below and 12 px at the sides, and
  16 px between two icons and before the toggles.
- **The line (#610)** before the first custom role, `.agent-types-line`, is
  1 px in `--tab-separator`, as the line between two project tabs, as tall
  as the columns, in the middle of the 16 px gap. It is an element of its
  own in the row, with side margins of minus 8.5 px, so the gap stays 16 px
  and no icon moves. It has `aria-hidden` and no role, so a screen reader
  skips it and the columns keep their group names. It is there only while
  a custom role is on, also when every built-in role is off: then the bar
  reads Generalist, the line, the custom roles.
- At the window's smallest width, 900 px, six icons fit. More than fit
  scroll sideways in their part of the bar, `.agent-types`, with no
  scrollbar drawn, and the toggles stay in view at the right end. Only a
  trackpad's sideways swipe scrolls them: unlike the project tabs
  ([[project-tabs]]), a mouse wheel does not (see Known debt). The bar is
  always as wide as the window: it never grows with its icons, since it has
  `min-width: 0` (the gotcha on [[window]]).
- The toggles are a grid of one column as wide as an icon: Keep awake's
  square on top, the appearance switch 8 px under it, where Generalist's
  Model field is. The square's row keeps its height where Keep awake is
  hidden, so the switch stays in its place.

## Decisions

- 2027-01-01 (#610): the custom roles come after the built-in roles, behind
  a line, as Jacob asked: "custom roles should be to the right of the
  standard roles, and maybe with a vertical divider". The order is the
  settings', so the bar and Settings > Roles agree ([[settings-roles]]). The
  main process sends `BarRole.custom`, as the window holds no truth. The
  line is an element of its own with minus margins, easy to measure in a
  test, and leaves the gap and the columns' widths as they were, so six
  icons still fit at 900 px. Ruled out: a pseudo-element on a column, as
  the project tabs draw theirs.
- 2026-12-15 (#201): every role a project has on is in the bar, and the bar
  is the one way to start a role by hand, built-in or yours. Since #139
  removed the New agent menu, nothing in the window started a role of yours.
  Ruled out: bringing back the New agent menu.
- 2026-12-13 (#165): the fields have no visible labels; empty, each says
  what it is, and the icon and its fields are one column of one width.
  Ruled out: the "Model" and "Effort" labels beside the fields, which took
  about 40 of the column's 128 px.

## Gotchas

- Generalist's key in the kept choices is still `general`, from before it
  was named Generalist (#154).
- Empty under a role means the project's setting, then the role file, though
  the field says "Default model" ([[models-and-effort]]).
- A role's title comes from a role file with no length limit, so a long one
  is cut with "..." on its icon ([[icons-and-emblems]]).
- A column's React key is on the `Fragment` that holds it and the line's
  slot, which is `null` when there is no line. So a column keeps its place
  among the Fragment's children and is not remounted when the line comes or
  goes, and each project still gets fresh columns. Keep the slot when
  changing it.

## Known debt

- 2026-12-20 (#485): a mouse wheel does not scroll the bar's icons
  (`.agent-types`) sideways, nor the terminal tabs above the terminal
  (`.terminal-tabs` in `TerminalPane.tsx`), though both scroll with a
  trackpad. The project tabs do, through the wheel listener in
  `useTabScroll` and `wheelScroll` ([[project-tabs]]). Not part of #485.
  Since #610 the custom roles sit at the right end, so a narrow window cuts
  them off first.
- 2027-01-01 (#611): `barRoles` in `src/main/projects/roles.ts` sets both
  `builtIn: role.source === 'built-in'`, for the emblem, and
  `custom: isCustomRole(role)` next to each other: two ways of writing one
  fact. Harmless, as they serve different readers.
- 2026-12-18 (#456): `AgentBar` calls `agentTypeEmblem(type.id)` for each type, which looks the type up by id again when the type is already at hand. Harmless, and it keeps one place that builds an agent type's emblem.
