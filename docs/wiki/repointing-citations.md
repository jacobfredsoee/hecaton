---
title: Repointing citations
summary: What still points at text a part of the move takes out of `docs/design.md` or off a wiki page, in four places, the searches that find each, and how a part checks that none is left.
updated: 2026-12-17
---

## What it does

When a part of the move into this wiki ([[moving-the-design]]) takes text
out of `docs/design.md`, or moves a fact from one wiki page to another,
whatever pointed at the old place must point at the page that now holds it.
This page says where such citations are, the searches that find them, and
how a part checks that it found them all.

## Where the code is

- Comments in `src`, `e2e`, `scripts`, `test` and `resources`, and in
  `electron-builder.yml` and the other config files of the repo's top
  folder, that cite a design section by number.
- `docs/design.md`: links and "(section N)" in the sections not moved yet.
- `docs/wiki/`: pages that cite "design section N", and every link from
  one page to another.
- `src/main/pairs/conflicts.test.ts`: uses `docs/design.md` as test data. It
  stays as it is.

## How it works

A part cites the new page wherever something cites what it moved, in four
places:

- **Code and build files.** Comments in the folders above, rewritten to name
  the page, such as `// See docs/wiki/merge-gates.md.` Only comments change.
- **The design itself.** Links and "(section N)" in the sections not moved
  yet. #263 repointed those to section 3, #264 the 16 to section 4, #265 the
  27 to sections 5 and 6, #266 the 23 to sections 7, 8, 10, 14 and 15,
  #267 the 3 to sections 18 and 20, #268 the 27 to section 9, #269 the 25
  to the first half of section 11, #270 the 17 to its second half, #271
  the 12 to section 12, #272 the 16 to section 13's parts about roles in
  general, #274 the 2 to the first half of section 16, and #275 the 9 to
  the rest of it and to section 17. A plain
  citation, such as "(section 8)" or "section 15" wrapped over two lines,
  has no link to repoint: rewrite it to link the page that holds the fact,
  as #266 did with four in sections 11 and 16.
- **The wiki's citations of the design.** Pages that cite "design section
  N", such as a glossary row or a librarian's page made from another issue.
- **The wiki's links to a fact that moved.** When a part splits a page, or
  moves a fact off the page an earlier part put it on, a link on another
  page that pointed at that fact still names a page that is there,
  so a check that every link resolves passes, but the page no longer holds
  the fact. #272 split [[role-files]] off [[roles]] and moved the layout of
  a brief to [[briefs]], and five links, on `skills.md`, `glossary.md`,
  `session-names.md`, `data-on-disk.md` and `event-log.md`, still sent the
  reader to `roles` until review found them.

To find the first three, search every file in the repo with
`git grep -nE "design sections?|sections? [0-9]+"`, then once more for lines
that end with "design" or "section", since the number is often on the next
line. "decision N" stays as it is: the numbers do not change, and
[[decisions]] keeps them. To check that a part is done, search for its own
numbers, allowing for a list such as "sections 11 and 19": #267 used
`git grep -nE "sections? [0-9, and]*(18|19|20|21)([^0-9]|$)"`.

To find the fourth, search for every link to each page a fact left, such as
`git grep -n '\[\[roles\]\]' docs/wiki`, read what each link is cited for,
and repoint those whose fact moved. The links that cite what stayed keep
the old page.

**What a moved section concludes about the app.** When a moved paragraph ends
with what the app does about it ("So the app ...") and a section not moved yet
decides that, the new page keeps one line that points there, such as "So the
app lists with `--all` (design section 9)." The `claude-code-*` pages had
such lines for section 9, which #268 repointed to its pages. A fact a new
page needs from a section not moved yet is linked the same way, with the
part that moves it: [[end-to-end-tests]] linked section 16 for how the
panes should look until #275 moved them. The part that moves that section
repoints them, and the search above finds them.

## Decisions

- 2026-12-15 (#265): where a new link makes a line of `docs/design.md` run
  past the wrap width, that one line is split in two and the rest of its
  paragraph is left as it is, so the diff stays in the lines the part
  changed. Ruled out: rewrapping the whole paragraph, which moved up to 50
  lines of section 16 that a later part moves anyway.
- 2026-12-15 (#264): a conclusion about the app that another section decides
  stays in that section, and the moved page keeps one line that points at it,
  so one fact has one place and the later part repoints the line. Ruled out:
  the conclusion as a dated decision on the moved page, which repeated
  section 9's **State** paragraph (the `--all` listing, found in review).

## Gotchas

- The "Done when" of a part names `src`, `e2e`, `scripts`, `test`,
  `resources` and `electron-builder.yml` only. `docs/design.md`,
  `docs/wiki/` and the repo's top folder cite sections too, so search them as
  well: `eslint.config.mjs` cited section 5 (#265), and
  `electron.vite.config.ts` cited section 20 (#267).
- A comment can cite two sections, of which the part moves only one:
  `e2e/flow.spec.ts` cited "design sections 11 and 19", and #267 kept
  "design section 11" next to the new pages.
- A test's name can cite a section, such as the data folder test in
  `src/main/platform/paths.test.ts`. It is a string, not a comment, and #265
  renamed it with the comments, since it changes no behaviour.
- A page that lands on `main` while a part is open can cite the section that
  part moves, and git merges it with no conflict. During #264, #282's
  "Shipped skill" glossary row and #284's [[agent-start]] both cited
  section 4, and during #265, #286's [[team-records]] cited section 6.
  Search `docs/wiki/` again after updating the branch from `main`.
- A comment cites a section by its number alone, so in a section two parts
  share ([[moving-the-design]]) it does not say which part's paragraph it is
  about: the first part reads each and repoints only those about its pages.
  #274 left 18 lines in code citing section 16, all about what #275 moved,
  and #275 repointed them with the 6 that cited section 17. A comment about
  two topics names both pages, as `src/main/layout/store.ts` names
  [[terminal-pane]] for the widths and [[projects-and-repos]] for the box.

## Known debt

- 2026-12-15 (#289, #294, #410): the lines #265, #266, #274 and #275 split
  in `docs/design.md` leave short tails, such as "and Main", "the large one
  in the bar," and "(#213):" in section 22. They go when #276 moves it.
  Section 11's went with #269, and section 16's with #274 and #275.
