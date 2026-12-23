---
title: Role drawings
summary: A project role's own icon, the drawing next to its role file: what the main process keeps of it as shapes in the emblem's colours, what it drops, when the role shows its letter instead and why, and the limits that keep a file from a repo harmless.
updated: 2026-12-23
---

## What it does

A project role ([[role-files]]) has an icon of its own, as the built-in
roles do, when its repo has a **role drawing** next to its role file:
`.hecaton/roles/<name>.svg`, so `game-dev.md` has `game-dev.svg` (#534). It
is drawn in the agent bar and on the role's small tile in the agents pane,
in place of the shared shield with a letter ([[icons-and-emblems]]).

The file comes from a repo, so it is never shown as it is. The main process
reads it as data and keeps only simple shapes, each in a paint of the
emblem's own: cream, gold or the tile's purple. The window draws those
shapes as it draws every emblem, and never gets the file's markup
([[security]]).

With no drawing, or one it cannot use, the role shows its letter and stays
valid, and its row in Settings > Roles says why ([[project-settings]]):
"game-dev.svg is not 48 by 48, so the role shows its letter." Your own
roles have no drawing: they keep the letter shield.

## Where the code is

- `src/main/roles/drawing.ts`: `readDrawing`, the pure reader, from the
  bytes of a file to `DrawingRead`, the drawing or the reason;
  `readDrawingFile`, the one read of a file; `drawingFile`, the drawing's
  name from the role file's; `ownDrawing`, a loaded role's drawing if it has
  one; `DRAWING_MAX_BYTES`. Inside it: `parseXml`, the XML reader, then
  `shapesIn`, `paintsOf`, `geometry`, `transformOf` and `paintOf`.
- `src/main/roles/project-roles.ts`: `ProjectRoleLibrary.read` reads each
  role file with its drawing, and `projectRolesFrom` gives the role its
  `icon` (`LoadedRole.icon` in `loader.ts`).
- `src/main/projects/roles.ts`: `barRoles`, the bar's emblem with the
  drawing, and `projectRoles`, the row's reason (`RoleRow.iconFallback` in
  `src/shared/projects.ts`). `src/main/sessions/agents.ts`:
  `AgentService.view` and `pairView`, the agents pane's emblem with it.
- `src/shared/emblems.ts`: `EMBLEM_COLOURS`, `AgentEmblem.drawing`,
  `roleEmblem` and `emblemAt` ([[icons-and-emblems]]).
- Tests: `src/main/roles/drawing.test.ts`, `project-roles.test.ts`,
  `src/main/projects/roles.test.ts`, `src/main/sessions/agents.test.ts`,
  `src/shared/emblems.test.ts` and `e2e/project-roles.spec.ts`.

## How it works

**The file.** An SVG whose top element is `svg`, with a `viewBox` of 48 by
48, the size every emblem is drawn in, at any origin: `0 0 48 48` and
`-24 -24 48 48` are both read, and the view box is kept as the drawing's
own. `width` and `height` are not read, so a file with them and no view box
falls back. It is UTF-8 and at most 64 KB.

**What is kept.** The shapes `path`, `circle`, `ellipse`, `rect`, `line`,
`polyline` and `polygon`, inside groups `g` at any depth, in the order they
are drawn. Each becomes path data, the form every emblem is drawn in: a
circle, an ellipse or a rectangle, its corners rounded by `rx` and `ry` as
SVG rounds them, is written as a path. A `path`'s `d` is kept only when it
is commands and numbers, starting with a move. A shape with no size, such
as a circle with no `r`, is dropped.

**What is read of each element:** `fill`, `stroke`, `stroke-width`,
`fill-rule` and `transform`, the presentation attributes. A group passes
its paints and transforms on to its shapes, and the top `svg` its paints to
all.

- With no fill, a shape is filled with SVG's own black, which becomes the
  purple, and with no stroke it has no line. A shape with neither a fill nor
  a line is dropped.
- A stroke width is a plain number or one in px, at most 48.
- A transform is `matrix`, `translate`, `scale`, `rotate`, `skewX` or
  `skewY` with numbers, and is written again from the numbers read, such as
  `rotate(45 24 24)`. An element whose transform cannot be read is dropped
  with its shapes, which would be drawn in the wrong place.
- `fill-rule="evenodd"` is kept, so a ring drawn as two circles has a hole.

**Colours.** Each colour becomes the nearest of the emblem's cream, gold and
purple by distance in red, green and blue (`paintOf`, from
`EMBLEM_COLOURS`). It reads hex with 3, 4, 6 or 8 digits, `rgb()` and
`rgba()` with numbers or percentages, and CSS's 16 basic names, such as
`white` or `navy`, in any case. `none`, a colour with no opacity, and
anything else, such as `currentColor`, `transparent` or a gradient's
`url(...)`, paint nothing: that part of the shape is not drawn. Any other
opacity is drawn full.

**What is dropped**, with everything inside it: every other element, such
as `script`, `a`, `image`, `use`, `style`, `text`, `filter`, `defs`,
`foreignObject`, a nested `svg`, or a prefixed one such as
`sodipodi:namedview`. A link is dropped with the shapes in it. And every
other attribute, such as `style`, `class`, `id`, `href`, `onclick`,
`filter`, `clip-path`, `opacity` and `display`.

**One drawing for both sizes.** `emblemAt(emblem, size)` gives the window
the drawing large, 68 px in the agent bar, and small, 16 px on its tile in
the agents pane, where a built-in emblem has a drawing for each size. Its
lines keep their width at both sizes (see Known debt). A team's agent gets
it too (`pairView`): a project role the taskmaster picked for a step (#222,
[[lead-pick]]).

**When the role shows its letter.** Each case has a reason on the role's
row, and each reason says the role shows its letter:

| Case | Reason |
| --- | --- |
| No drawing | There is no game-dev.svg, so the role shows its letter. |
| Larger than 64 KB | game-dev.svg is larger than 64 KB, so the role shows its letter. |
| Not XML the reader can read, not UTF-8, not an `svg`, or nested too deep | game-dev.svg cannot be read: `<g>` is closed by `</svg>`. The role shows its letter. |
| No view box of 48 by 48 | game-dev.svg is not 48 by 48, so the role shows its letter. |
| No shape kept | game-dev.svg has no shape the app can draw, so the role shows its letter. |

A drawing never makes a role invalid. What cannot be read as a file, such
as a folder of that name, gives no bytes, which cannot be read as a drawing
either.

**Read again with the role file.** `ProjectRoleLibrary.read` reads each
role file of a repo's `.hecaton/roles/` with the drawing next to it, on the
same watch and 5 s poll ([[roles]]). A changed drawing counts as a change,
so the bar follows it within a few seconds. A drawing with no role file
next to it is never read.

**The limits**, since the file comes from a repo and is read in the main
process:

- At most 64 KB + 1 byte is read (`readDrawingFile`), so a larger file is
  told apart without being read whole.
- The XML reader is the app's own (`parseXml`). It reads elements and their
  quoted attributes, and skips the declaration, comments, CDATA, a DOCTYPE
  and text. It expands no entity, so a DOCTYPE's own entities read nothing
  in.
- Elements nest at most 32 deep (`DRAWING_MAX_DEPTH`), so the walk through
  them cannot overflow.
- Every pattern can match in one way only, so a long run of digits is read
  in one pass. `drawing.test.ts` reads 64 KB of crafted input within 1 s.
- The window gets only paints from a fixed list, a view box, transforms
  written from numbers, and path data of commands and numbers
  ([[security]]).

## Decisions

- 2026-12-22 (#534, decided with Jacob in #222): a project role has an icon
  of its own, a drawing next to its role file, drawn by the agent that makes
  the role (#535). One drawing serves both sizes. Ruled out: a second, small
  drawing; and icons for your own roles, which keep the letter shield.
- 2026-12-23 (#534): only presentation attributes are read, and the `style`
  attribute is dropped with the rest, as the issue drops styles. Ruled out:
  reading a fill out of `style`.
- 2026-12-23 (#534): colours snap to the nearest emblem paint, and besides
  hex, `rgb()` and `rgba()` only CSS's 16 basic names are read. Ruled out:
  CSS's full list of about 150 names.
- 2026-12-23 (#534): a view box of 48 by 48 is read at any origin, and kept
  as the drawing's own. Ruled out: reading `width` and `height` in place of
  a view box: a drawing with only those falls back.

## Gotchas

- Colours written in `style`, as editors such as Inkscape write them, are
  dropped, so the shapes are drawn all in the purple, SVG's own black. Give
  each colour as an attribute, such as `fill="#f2b544"`.
- The drawing is named after the role file, not the role's `name`:
  `tester.md` with `name: game-dev` has `tester.svg`.
- Every project role with no drawing has a reason on its row, "There is no
  game-dev.svg, so the role shows its letter."

## Known debt

- 2026-12-23 (#539): `display="none"`, `visibility` and the opacity
  attributes are not read (`paintsOf` in `src/main/roles/drawing.ts`), so a
  hidden layer or a fully transparent shape is drawn. An agent's drawing is
  unlikely to have them.
- 2026-12-23 (#539): on the small tile a drawing keeps its own line widths:
  a line 1 wide comes out at a third of a pixel, where the built-in small
  drawings use 3.6, 1.2 px. The issue chose one drawing for both sizes, so
  the skill of #535 should ask for lines thick enough to read small.
- 2026-12-23 (#539): `parseXml` in `src/main/roles/drawing.ts` skips a
  leading `\uFEFF`, but `TextDecoder` already strips a BOM, so the check
  never fires.
- 2026-12-23 (#539): a reason can repeat a long element name from the file,
  such as `it holds <...>, not <svg>`, with no cap. It shows only on the
  Settings row.
