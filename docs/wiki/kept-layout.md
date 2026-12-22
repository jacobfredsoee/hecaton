---
title: Kept layout
summary: The layout the main process keeps in `layout.json`, the side panes' widths, the strip's largest height and whether the project box is open: `LayoutStore`, `useKeptLayout`, the one hook through which the window reads and keeps each part, and what a new part takes.
updated: 2026-12-22
---

## What it does

The window's layout is one for the whole app, not one per project, kept by
the main process in `layout.json` ([[data-on-disk]]), not in the window's
storage, so it survives a restart. It has three parts: the side panes'
widths and the strip's largest height, which you choose with a handle
([[pane-sizes]]), and whether the project box is open
([[projects-and-repos]]). The window reads and keeps each part the same way,
through one hook.

## Where the code is

- `src/shared/layout.ts`: `Layout`, and `DEFAULT_LAYOUT`, each part at its
  default: `DEFAULT_PANE_WIDTHS`, `DEFAULT_STRIP_HEIGHT` and
  `DEFAULT_PROJECT_BOX_OPEN`.
- `src/main/layout/store.ts`: `LayoutStore`, over `layout.json`, with its
  `fileSchema`.
- `src/renderer/src/layout/useKeptLayout.ts`: `useKeptLayout` and
  `KeptLayout`. Its callers, in the same folder: `usePaneWidths.ts`,
  `useStripHeight.ts` and `useProjectBoxOpen.ts`.
- IPC, typed in `src/shared/ipc.ts` and handled in
  `src/main/ipc/handlers.ts`: `layout.get`, `layout.setPaneWidths`,
  `layout.setStripHeight`, whose height is a whole number from 80 to 4000,
  and `layout.setProjectBoxOpen`.
- Tests: `src/shared/layout.test.ts` (`DEFAULT_LAYOUT`),
  `src/main/layout/store.test.ts` and `src/main/ipc/handlers.test.ts`; end
  to end, `e2e/layout.spec.ts` and the project box tests in
  `e2e/projects.spec.ts`.

## How it works

**The main process.** `LayoutStore.load` reads `layout.json` at start, with
`readJsonOrSetAside`; no file is the default layout. Each setter keeps its
value, within its limits, and writes the whole layout. A number is read and
then kept within the limits, so a file written under other limits still
loads, and a part an older file does not have, or has of the wrong type, is
its default: `fileSchema` reads `stripHeight` and `projectBoxOpen` with a
`.catch` of their defaults.

**The window (#524).** `useKeptLayout(field, keep)` holds one part. `field`
is the part's name in `Layout`, and `keep` the one request that differs per
part, such as `layout.setStripHeight`.

- It starts at the part's default, `DEFAULT_LAYOUT[field]`, asks
  `layout.get` once and takes its field from the answer, unless a change
  was made before the answer arrived: that change wins.
- It returns `{ value, show, save }`. `show` shows a value at once without
  keeping it, for a change in progress. `save` shows it and has the main
  process keep it through `keep`, and logs a failed write to the console,
  naming the field by its key, such as `Keeping paneWidths failed: ...`.
- `usePaneWidths` and `useStripHeight` add only what is theirs, measuring
  their room and `resizing` ([[pane-sizes]]). `useProjectBoxOpen` is a call
  of it that returns `[open, save]`.

**A new part** is made in four places:

- In `src/shared/layout.ts`, a field in `Layout`, and its default as a
  constant of its own and in `DEFAULT_LAYOUT`.
- In `LayoutStore`, as for `stripHeight` (#522): a private field, a setter
  that writes, the field in `load` and `layout`, and a field in
  `fileSchema` read with a `.catch` of its default, so a `layout.json`
  written before the part still loads (Gotchas).
- A `layout.set*` request in `src/shared/ipc.ts`, with its handler and
  argument schema in `src/main/ipc/handlers.ts`.
- One `useKeptLayout` call, with its `keep` defined at module level
  (Gotchas).

## Decisions

- 2026-12-12 (#75): the pane widths are one layout for the whole app, kept
  by the main process, and so are the parts added since (#126, #522).
  Ruled out: a layout per project, and the window's own storage.
- 2026-12-22 (#524): the three copies of reading and keeping a part of the
  layout are one hook, `useKeptLayout`, which takes the field's name and the
  one request that differs, so a fix, such as reading `layout.get` once,
  reaches every part. It logs a failed write itself, naming the field, in
  place of three hand-worded messages, and `useProjectBoxOpen` kept
  `[open, setOpen]`, so `ProjectBox` and the end-to-end tests did not
  change. Ruled out: a flag or mode per caller; moving `LayoutStore` onto
  `DEFAULT_LAYOUT`, as its zod `catch`es and private fields hold the three
  defaults but no `Layout`, so they are no copy; and a unit test of the
  hook, as the window's tests have no DOM ([[testing]]).

## Gotchas

- A new field in `fileSchema` needs its `.catch`. Without it, a
  `layout.json` written before the part does not fit the schema, and
  `readJsonOrSetAside` sets the whole file aside: the widths, the strip's
  height and the project box all go back to their defaults
  ([[data-on-disk]]).
- `useKeptLayout`'s `keep` must stay the same between renders, or `save`
  changes on every render: each caller defines it at module level, such as
  `keepPaneWidths` in `usePaneWidths.ts`, never as an inline arrow.

## Known debt

- 2026-12-22 (#531): each part still sends its own `layout.get` at start,
  three requests for one file. Reading it once for every part is now one
  change, in `useKeptLayout`.
- 2026-12-22 (#531): only `useKeptLayout`'s doc comment says that `keep`
  must stay the same between renders (Gotchas). Nothing checks it.
- 2026-12-22 (#531): `useKeptLayout` has no unit test of its own, as the
  window's tests have no DOM to render a hook in ([[testing]]). The
  end-to-end tests of both kinds of handle in `layout.spec.ts`, and of the
  project box in `projects.spec.ts`, cover it.
