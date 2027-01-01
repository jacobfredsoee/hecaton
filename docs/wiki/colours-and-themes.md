---
title: Colours and themes
summary: The window's colours as variables with a light value each, the contrast limits and how a selection is marked, the checks, light mode with View > Appearance and the appearance switch, and the terminals' themes. The label pills' colours are on label-colours.
updated: 2027-01-01
---

## What it does

The window is light or dark. By default it follows the Mac, and **View >
Appearance** or the appearance switch under Keep awake sets it for the whole
app (#157, #163). Every colour in the window is a variable with a value for
each mode, held to contrast limits that a unit test checks, and what is
selected can be picked out at a glance (#83). The colour of each label's
pill is on [[label-colours]].

## Where the code is

- `src/renderer/src/styles.css`: every colour variable in its `:root` rule,
  their light values in the `@media (prefers-color-scheme: light)` block
  after it, `:focus-visible`, and the switch's `.appearance-*` rules.
- `src/renderer/src/theme/contrast.ts`: `contrastRatio` (WCAG 2).
- `src/renderer/src/theme/palette.ts`: the limits `TEXT_MINIMUM`,
  `LINE_MINIMUM` and `SELECTED_MINIMUM`; the sets `SURFACES`, `TEXT_COLOURS`,
  `LINE_COLOURS`, `TEXT_ON_FILLS` and `AROUND_SELECTED`; `PROJECT_TAB_RULES`,
  `APPEARANCE_SWITCH_RULES`, the emblems' rules and `CONTRAST_RULES`; and
  `contrastFailures`, `rootVariables`, `lightVariables`,
  `coloursOutsideVariables` and `undeclaredVariables`.
- `src/shared/appearance.ts`: `APPEARANCES`, `DEFAULT_APPEARANCE`,
  `SWITCH_POSITIONS`, `appearanceAt`, `appearanceForKey` and
  `appearanceTooltip`.
- `src/renderer/src/appearance/`: `AppearanceSwitch` and `useAppearance`,
  over `appearance.get`, `appearance.set` and `appearance.changed`.
- `src/main/appearance/`: `AppearanceStore` in `store.ts`, which keeps
  `appearance.json`, and `appMenuTemplate` in `menu.ts`. `src/main/index.ts`
  applies a choice (`applyAppearance`); `hasAppMenu` in
  `src/main/platform/app-menu.ts`.
- `src/renderer/src/theme/terminal.ts`: `DARK_TERMINAL_THEME`,
  `LIGHT_TERMINAL_THEME` and `terminalTheme`, which
  `src/renderer/src/terminals/registry.ts` applies.
- Tests: `contrast.test.ts`, `palette.test.ts` and `terminal.test.ts` in
  `src/renderer/src/theme/`; `src/shared/appearance.test.ts`;
  `menu.test.ts` and `store.test.ts` in `src/main/appearance/`; and
  `e2e/appearance.spec.ts`, `e2e/appearance-switch.spec.ts`,
  `e2e/project-tabs.spec.ts`, with `e2e/colours.ts`.

## How it works

**The limits (#83).** Every colour in `styles.css` is a variable in its
`:root` rule, with its light value in the light block after it, and the
style rules only use the variables. The terminal draws its own colours,
which belong to the program in it; the terminal pane's background, `--bg`,
is the terminal's own, so there is no seam around it.

- Text, including muted text, labels, badges and placeholders, reaches 4.5:1
  against every background it is drawn on: the window, the panes, the bars,
  the strip behind the project tabs and the selection. Text on a filled
  shape of its own, such as the red count of what needs you, reaches 4.5:1
  against its fill.
- Lines that separate panes or outline a control (buttons, inputs, tabs,
  the label filter's chips and badges) reach 3:1 against every background,
  and so does a drag handle's line while it is drawn, on hover, focus or
  drag. A coloured label pill is the exception ([[label-colours]]). A badge or
  notice in colour is outlined in its own colour. Lines that only space rows
  apart in a list (`--border-quiet`) stay quiet, so they do not compete with
  the selection.
- The keyboard focus ring is a 2 px outline in the accent colour, at least
  3:1.

**The selection (#83, #182).** Wherever one item of several is selected
(project tabs, terminal tabs, the agent in the agents pane, the issue in the
list), it has its own background, at least 1.3:1 against the backgrounds
around it, full-strength text, and a shape that marks it, so it does not
depend on telling colours apart. For terminal tabs and rows the shape is an
accent line 2 px wide: along the bottom of a terminal tab, the left of a row.
For project tabs it is the folder ([[project-tabs]]), with no accent line.
Tabs and agents that are not selected have quieter text; in the issue list
the other titles turn quieter only while an issue is shown, since the list is
also read on its own.

- `PROJECT_TAB_RULES` checks the project tabs as a set: the selected tab
  (`--bg-bar`) against the strip (`--bg-strip`) at 1.3:1, its outline and
  the lines between tabs, `--tab-separator`, which the row's scrollbar thumb
  is drawn in too (#485), against the strip at 3:1, and the names at 4.5:1 on
  the strip, on a tab under the pointer and on the selected tab. The strip
  is darker than the agent bar in both modes, and the usage bar's track, on
  the strip, has the agent bar's colour.

**The checks.** `palette.test.ts` reads `styles.css` itself. It checks every
pair against its limit in both modes, that every colour variable has a light
value and every variable used is declared, and finds any colour written
outside a variable (`coloursOutsideVariables`). It fails if `--border` or
`--text-muted` is set back to its value from before #83. The pairs
and limits of the project tabs, the appearance switch and the small emblem's
tile are written once, in `PROJECT_TAB_RULES`, `APPEARANCE_SWITCH_RULES` and
`SMALL_EMBLEM_RULES`, and the tests run the stylesheet against those with
`contrastFailures`. Add a pair to the constant, not by hand to the test too:
such copies were removed in #596.

**Light mode (#157).** The main process keeps the choice, System (the
default), Light or Dark, and sets `nativeTheme.themeSource` to it before the
window is made, so the window opens as chosen. That sets what
`prefers-color-scheme` says in the window, and what the native title bar and
menus are drawn in. With System it follows macOS at once, also with Auto.
The light values are a `@media (prefers-color-scheme: light)` block over
`:root`, and `color-scheme` follows, so scrollbars, form fields and native
controls match. Switching never reloads the window, restarts a terminal or
loses scrollback: only the colours change.

- **View > Appearance** has three radio items, **System**, **Light** and
  **Dark**. The menu bar is Electron's own menus, built from their roles by
  the pure `appMenuTemplate`: the app menu on macOS, File, Edit, View with
  Appearance at its end, and Window.
- The choice is for the whole app, not per project, and kept across a
  restart in `appearance.json` ([[data-on-disk]]).

**The appearance switch (#163, #171)** sets the same choice from the window,
under Keep awake at the right end of the agent bar ([[agent-bar]]). It is a
track as wide as the Keep awake square and 18 px tall, where Generalist's
Model field is, with a knob that sits **left for Light, in the middle for
System and right for Dark**. A small sun at the track's left end, a computer
screen on a stand in its middle and a moon at its right end say which place
is which.

- A click on a third of the track moves the knob there. It slides in 120 ms,
  or jumps with reduced motion.
- For the keyboard and screen readers it is a slider named "Appearance" with
  three steps, said as "Light", "System" or "Dark". Left and Right move it a
  step (Down and Up too), and Home and End go to Light and Dark. Its tooltip
  names the place, and for System says it follows the system's setting.
- The three icons are inline SVG in a 12 by 12 view box, 10 px on the track,
  level with each other, each where the knob sits for it, with the same line
  width and round ends. The knob is filled in `--text` in all three places,
  with its icon drawn on it in `--bg`. The track is drawn like a field,
  `--bg` inside a `--border` line, with the bar's gold rim on hover. The
  knob and the icons (`--text-muted`) reach 3:1 on the track and the bar,
  in both modes (`APPEARANCE_SWITCH_RULES`).
- **The switch and View > Appearance are one choice** and always agree. The
  switch shows what the main process sends (`appearance.changed`) and sends
  back what you click (`appearance.set`). A choice in either is applied at
  once: the main process sets `themeSource`, checks the menu's item and tells
  the switch, then writes `appearance.json`.

**Terminals** have a light theme: a white background, which is the light
`--bg`, dark text and cursor, the window's selection colour, and all 16 ANSI
colours, each chosen to reach 4.5:1 on white, which xterm's yellow and white
do not. An open terminal switches at once, on a change of
`matchMedia('(prefers-color-scheme: light)')`. In dark mode a terminal has
the window's `--bg` and `--text`, with xterm's own ANSI colours, cursor and
selection. What Claude Code prints keeps your Claude Code theme, which the
app does not change ([[claude-code-terminal]]): for light mode, switch Claude
Code to its light theme with `/theme`. That holds for all its sessions, also
in other terminals.

**What keeps its colours in both modes.** Label pills, whose text is chosen
against their fill ([[label-colours]]), and the emblems with the ring that
turns on their tile ([[icons-and-emblems]]). Only an emblem's border follows
the window, and its hover rim, a deeper gold in light mode so it reaches 3:1
on the light bar.

## Decisions

- 2026-12-13 (#182): in dark mode the bars, `--bg-bar`, became a little
  lighter than the window (`#24272e`), so the strip could be darker than
  them, and `--bg-selected` and `--border` a little lighter to keep their
  limits against the bars. Ruled out: the bars as the darkest colour, as
  they were, which left no darker colour for the strip.
- 2026-12-13 (#171): the knob shows a computer for System. Ruled out: the
  half-filled, half-hollow knob from before, which said System only by its
  shape.
- 2026-12-13 (#163): the choice can also be made from the window, so it is
  not missed in the menu bar, and the two are one choice the main process
  keeps. Ruled out: View > Appearance as the only place to choose.
- 2026-12-13 (#157): the menu bar is Electron's own menus, built from their
  roles, so copy, paste, reload and the other defaults stay. Ruled out:
  Electron's Help menu, which links to Electron's website.
- 2026-12-12 (#83): higher contrast in the whole window, and a selection
  that stands out at 1.3:1, up from 1.1:1 to 1.25:1. Asked for during the
  beta check, when four project tabs made the selected one hard to find.
  Ruled out: the colours from before, which `palette.test.ts` keeps out.

## Gotchas

- A pane's drag handle draws its accent line only on hover, focus or drag,
  and its focus shows that line in place of the window's focus ring.
- `coloursOutsideVariables` reads `styles.css` only, so a colour set inline,
  as a label pill's fill is ([[label-colours]]), is not checked. It finds a
  named colour only in the properties `COLOUR_PROPERTY` matches.
- `--shadow` and `--backdrop` have an alpha, so no contrast rule checks them.

## Known debt

Nothing yet.
