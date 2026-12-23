---
title: Icons and emblems
summary: The emblems drawn in the app icon's style for Generalist, the five built-in roles, your own roles and project roles, and a project role's own drawing, the emblem button of the agent bar and its sizes, the large and small drawing of each emblem, and how the main process decides which emblem an agent has.
updated: 2026-12-23
---

## What it does

Every icon in the agent bar ([[agent-bar]]), and the keep-awake toggle
([[keep-awake]]), is an **emblem** on a button: one simple picture, its
charge, drawn in the app icon's style and colours (`build/icon.svg`) on the
app icon's purple tile (#131). The emblems are one family and differ only in
their picture:

| Emblem | Picture |
| --- | --- |
| Generalist | A cream speech bubble with a gold rim and a purple plus in it: a new chat |
| Taskmaster | A cream banner with a swallowtail on a gold pole, with a purple star on it |
| Planner | A scroll, rolled at the top and the bottom, with lines of writing |
| Worker | A hammer, its handle cream and its head gold |
| Reviewer | A magnifying glass, a cream ring on a gold handle |
| Librarian | An open book |
| A project role with a drawing | Its own picture, from the drawing next to its role file, in cream, gold and purple (#534, [[role-drawings]]) |
| Your own roles, and a project role with no drawing | One shared emblem: a plain cream shield with a gold rim, and on it the first letter of the role's title in the tile's purple |

Each emblem has two drawings (#200): a large one for the agent bar and a
small one in front of each agent's name in the agents pane, so you see at a
glance what runs. A project role's own drawing is one for both sizes. The
keep-awake cup is drawn from the same parts.

## Where the code is

- `src/shared/emblems.ts`: `EMBLEMS`, both drawings of every emblem side by
  side (`EmblemSizes`), with `Emblem`, `EmblemShape`, `EmblemPaint`,
  `EmblemLetter`, `EMBLEM_VIEW_BOX`, `EMBLEM_LINE_WIDTH`,
  `EMBLEM_SMALL_LINE_WIDTH` and `EMBLEM_COLOURS`; `roleEmblem`,
  `titleLetter` and `AgentEmblem`, what the main process sends; `emblemAt`,
  what the window draws at a size. `titleLetter` uses `firstCharacters` from
  `src/shared/agents.ts`.
- `src/main/roles/drawing.ts`: the reader of a project role's drawing, and
  `ownDrawing`, a loaded role's drawing if it has one ([[role-drawings]]).
- `src/shared/agent-types.ts`: `agentTypeEmblem`, Generalist's emblem for a
  chat, a talk or an explainer. `src/shared/keep-awake.ts`: the cup
  ([[keep-awake]]).
- Where the main process gives each agent its emblem: `barRoles` in
  `src/main/projects/roles.ts`, for the bar, and `AgentService.view` and
  `pairView` in `src/main/sessions/agents.ts`, for the agents pane
  (`AgentView.emblem`).
- The window: `EmblemButton` in `src/renderer/src/agents/EmblemButton.tsx`,
  the one component that draws an emblem button, an agent type's, a role's
  or the keep-awake toggle; `EmblemImage.tsx` draws an emblem as inline SVG,
  each shape one `<path>`, and `SmallEmblem.tsx` the small one on its tile.
  `AgentColumn` in `AgentBar.tsx` and `SmallEmblem` pick the drawing with
  `emblemAt`.
- `src/renderer/src/styles.css`: the `--emblem-*` colours, `--bar-icon-size`,
  `.emblem-button`, with its busy ring under `[aria-busy='true']` and the
  `@keyframes activity-turn` beside it, `.emblem-art`, `.emblem-name`,
  `.agent-emblem` and `.emblem-letter`.
- `src/renderer/src/theme/palette.ts`: the emblems' contrast rules,
  `EMBLEM_TILE`, `EMBLEM_ON_TILE`, `EMBLEM_NAME`, `EMBLEM_INK_ON`,
  `EMBLEM_LETTER` and `SMALL_EMBLEM_RULES` ([[colours-and-themes]]).
- Tests: `src/shared/emblems.test.ts`, `src/renderer/src/theme/palette.test.ts`,
  `src/main/projects/roles.test.ts`, and `e2e/agent-bar.spec.ts`,
  `e2e/pairs.spec.ts`, `e2e/librarian.spec.ts` and
  `e2e/project-roles.spec.ts`.

## How it works

**The emblem button (#131, #141, #154, #165).** Every emblem button is the
same square, name included: `--bar-icon-size`, 104 px. It has 8 px of room
inside on every side and 4 px between the drawing and the name. The square
drawing, 68 by 68, takes the height the name leaves, centred, and the name is
under it on one line at 11 px, in the emblem's cream. The name is the
button's accessible name and the first line of its tooltip, so what you see
and what a screen reader says match.

- `--bar-icon-size` is also the width of a column of the agent bar, so the
  icon and its Model and Effort fields are one column of one width.
- On hover the button gets a gold rim and a glow. With no project it is grey
  and dim, name and all, so no colour says it can be clicked.
- While a start runs, the emblem dims under a turning ring, centred on the
  emblem and not on the name, which stands still with reduced motion.
- The emblems are inline SVG drawn from data, never loaded from the network.
  A letter is written as text by React, never as markup.

**The drawings.** Each emblem is a list of shapes, each a path with a fill,
a line or both, in one of the emblem's paints (`EmblemShape`). Only a
project role's drawing uses its two other fields, `fillRule: 'evenodd'` and
`transform`. Both sizes are drawn in a 48 by 48 view box. A large
drawing's thin line is 1.6 wide; a small one's is 3.6, a little over a
pixel at 16 px. A bold line, such as Generalist's plus, is twice the thin
one in both. A picture made for 68 px does not read at 16, so some small
drawings have fewer parts: the banner loses its knob and star, the glass its
glint, the scroll keeps two lines of writing and the book one per page. The
others are only drawn heavier, and the bubble and the shield fill more of
the tile.

**The small emblem (#200)** is on a tile of its own: 18 px, rounded (4 px),
the app icon's purple, outlined in `--border` as the buttons are, so it
stands apart at 3:1 from the row behind it in both modes, selected or not.
Every row of the agents pane starts with one, so the names line up: a team's
agents have their role's, an agent from the agent bar its role's, and a
chat, a talk or an explainer Generalist's bubble. Its tooltip is the role's
title, or "Generalist" for a chat, a talk or an explainer
(`agentTypeEmblem`).

**The letter of your own roles and project roles.** The first character of
the role's title as you see it, in upper case: "Planner" gives P. An emoji
or a letter with its accent stays whole, a digit is shown as it is, and a
letter whose upper case is two letters, such as ß, stays as it is
(`titleLetter`).

**The main process decides** which emblem each agent has, and the letter:
the pure `roleEmblem` takes a role's name, its title, whether it is built
in, and a project role's drawing (`ownDrawing`), and gives an `AgentEmblem`:
the emblem's id, the letter if any, the tooltip, the title, and the drawing
if any. A built-in role is matched to its picture by its name. A project
role with a drawing gets it, with the id `yours` and no letter
([[role-drawings]]). Any other role, built in with no picture, yours or a
project role with no drawing, gets the shared emblem with its letter. The
window draws what it is sent, through `emblemAt(emblem, size)`: the drawing
at both sizes, else the emblem's drawing at that size. Only Generalist's
emblem it takes from `AGENT_TYPES`, which it shares with the main process.

**The colours** are variables in `styles.css`, the same in both modes:
`--emblem-tile-top` and `--emblem-tile-bottom` for the tile, `--emblem-cream`,
`--emblem-gold`, `--emblem-ink` for the purple drawn on them, and
`--emblem-grey` for the keep-awake cup when it is off. Cream, gold and grey
reach 3:1 on the tile (WCAG 1.4.11), and the button's name, in cream, 4.5:1,
as all text does (`EMBLEM_NAME`). The purple is the tile's own colour,
so it is drawn on the emblem's cream or gold, at 3:1 there, and the letter
reaches 4.5:1 on the shield. Only the border and the hover rim follow the
window's mode ([[colours-and-themes]]). The main process has the cream,
gold and purple too, as `EMBLEM_COLOURS`, to turn a project role's drawing
into them ([[role-drawings]]); `palette.test.ts` holds them equal to the
stylesheet's.

## Decisions

- 2026-12-23 (#534): every shape of a project role's drawing becomes path
  data, so `EmblemShape` stays one path with its paints, with two optional
  fields only a drawing uses, `fillRule` and `transform`, and `EmblemImage`
  stays one loop over `<path>`. Ruled out: a kind of shape per SVG element,
  which the window would draw element by element.
- 2026-12-23 (#534): `AgentEmblem.drawing` is optional, and a project role's
  drawing keeps the id `yours`, the fallback, with no letter. The window
  picks what to draw with `emblemAt`. A team's agent whose role is not
  loaded still counts as built in (`pairView`).
- 2026-12-14 (#200): a built-in role is matched to its picture by its name.
  The rule that code never reads a role's name is for the controller's
  decisions, and a picture is not one. Your own roles share one emblem with
  their letter.
- 2026-12-14 (#200): both sizes of an emblem are data in one place,
  `EMBLEMS`, so a role's two drawings cannot drift apart.
- 2026-12-13 (#165): the emblem button is 104 px. #165 asked for 96, but
  "Default effort" with macOS's own select arrow needed 101; with the Model
  field's arrow (#179) it needs 95, and the width stays 104. If "Keep
  awake", "Keeping awake", "Default model" or "Default effort" ever does not
  fit, the one width grows for all of them. Ruled out: a smaller text, or
  one cut with "...". The bar became 36 px taller than with #154's 68 px
  squares.
- 2026-12-13 (#154): emblems are square, with one picture and no arms or
  hands. Ruled out: #131's wider emblems with eight of the app icon's arms
  fanned out behind the picture.

## Gotchas

- Only the four fixed texts are held to fit the square, by
  `e2e/agent-bar.spec.ts` on macOS. A role's title comes from its file with
  no length limit, and a long one is cut with "..." (`.emblem-name`).
- The worker's gold head has a purple outline along its whole edge, so half
  of it lies on the tile and the cream handle. It cannot be seen on the
  tile, which has the same colour. `palette.test.ts` checks which fills a
  drawing has, not where its purple is drawn.
- A team's agent gets its emblem's tooltip and letter from its role's
  title (`pairView`), or from its name with a capital first letter when its
  role is no longer loaded, and that role then counts as built in. A
  project role the taskmaster picked for a step (#222, [[lead-pick]]) has
  its drawing, else the shared emblem with its letter. Your own roles are
  never in teams.
- `EMBLEM_COLOURS` in `src/shared/emblems.ts` copies the stylesheet's
  `--emblem-cream`, `--emblem-gold` and `--emblem-ink`, so a change to one
  must go to both. `palette.test.ts` fails until it does.
- Changing `--bar-icon-size` moves every pane, which start under the agent
  bar ([[window]]).
- The busy ring turns with `@keyframes activity-turn`, named for the ring
  that turns on a project's tab while an agent works (#82, #510,
  [[project-activity]]). Both rings use them, the busy ring in 0.9 s and the
  tab's in 2.4 s, so a change to them moves both. They sit next to the busy
  ring in `styles.css`, where #502 moved them, with a comment that names
  both rings.

## Known debt

- 2026-12-23 (#539): `roleEmblem` is called the same way twice, in
  `barRoles` (`src/main/projects/roles.ts`) and `AgentService.view`
  (`src/main/sessions/agents.ts`), each working out `builtIn` and `drawing`
  from a loaded role. `pairView` differs in what a role that is not loaded
  counts as, so a shared helper would need a flag. They stay apart.
