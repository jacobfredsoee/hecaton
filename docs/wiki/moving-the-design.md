---
title: Moving the design into the wiki
summary: How a part of `docs/design.md` moves into the wiki, and what to search for so nothing still cites the section it moved.
updated: 2026-12-15
---

## What it does

`docs/design.md` is moved into this wiki in 14 parts, one pull request each
(#221, parts #263 to #276). The map at the top of the design names each part's
pages, the issue that moves it, and whether it has moved. The rules of the
move are in #221, under "The rules, for any repo" and its Clarified section of
2026-12-15, and each part's issue holds its own rows of the map. This page
holds what the parts so far found that those rules do not say.

## Where the code is

- `docs/design.md`: the map at its top, and every section not moved yet. A
  section that has moved keeps its heading, with one line that names its
  pages.
- `docs/wiki/`: the pages each part makes, with one line each in `index.md`.
- Comments in `src`, `e2e`, `scripts`, `test` and `resources`, and in
  `electron-builder.yml` and the other config files of the repo's top
  folder, that cite a design section by number.
- `src/main/pairs/conflicts.test.ts`: uses `docs/design.md` as test data. It
  stays as it is.

## How it works

A part cites the new page wherever something cites the section it moved, in
three places:

- **Code and build files.** Comments in the folders above, rewritten to name
  the page, such as `// See docs/wiki/merge-gates.md.` Only comments change.
- **The design itself.** Links and "(section N)" in the sections not moved
  yet. #263 repointed those to section 3, #264 the 16 to section 4, #265 the
  27 to sections 5 and 6, and #266 the 23 to sections 7, 8, 10, 14 and 15. A
  plain citation, such as "(section 8)" or "section 15" wrapped over two
  lines, has no link to repoint: rewrite it to link the page that holds the
  fact, as #266 did with four in sections 11 and 16.
- **The wiki.** Pages that cite "design section N", such as a glossary row or
  a librarian's page made from another issue.

To find them all, search every file in the repo with
`git grep -nE "design sections?|sections? [0-9]+"`, then once more for lines
that end with "design" or "section", since the number is often on the next
line. "decision N" stays as it is: the numbers do not change, and
[[decisions]] keeps them.

**What a moved section concludes about the app.** When a moved paragraph ends
with what the app does about it ("So the app ...") and a section not moved yet
decides that, the new page keeps one line that points there, such as "So the
app lists with `--all` (design section 9)." The `claude-code-*` pages have
such lines for section 9. The part that moves that section repoints them, and
the search above finds them.

## Decisions

- 2026-12-15 (#266): where the design and the code disagree, the page says
  what the code does, and the pull request body lists each correction. A
  mismatch that looks unintended, such as a method only tests call, goes
  under Gotchas on its page and is not fixed, since a part changes no
  behaviour. Ruled out: fixing the code in the part, which the move's rules
  keep out of scope.
- 2026-12-15 (#265): when the map sends a fact to one page and another page
  already holds that topic, the fact goes onto the page that holds it, and
  the map row names both pages, so one fact has one place. #265 put what a
  team record holds on [[team-records]], which #286 added while the part was
  open, not on [[data-on-disk]] as the map said. Ruled out: keeping it on the
  map's page too, which put one fact in two places.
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
- A test's name can cite a section, such as the data folder test in
  `src/main/platform/paths.test.ts`. It is a string, not a comment, and #265
  renamed it with the comments, since it changes no behaviour.
- A page that lands on `main` while a part is open can cite the section that
  part moves, and git merges it with no conflict. During #264, #282's
  "Shipped skill" glossary row and #284's [[agent-start]] both cited
  section 4, and during #265, #286's [[team-records]] cited section 6.
  Search `docs/wiki/` again after updating the branch from `main`.
- A section's paragraph names are the bold words that open each paragraph, as
  they were on 2026-12-15. The map uses them to name a part.

## Known debt

- 2026-12-15 (#285): six prose lines of section 9 in `docs/design.md` run
  past the wrap width, where "(section 4)" became a link to a `claude-code-*`
  page. Prettier keeps prose as it is, so `format:check` passes. They can be
  rewrapped when #268 moves section 9.
- 2026-12-15 (#289, #294): the lines #265 and #266 split in
  `docs/design.md` leave short tails, such as "really", "librarian" and
  "**Refresh**. Nothing in the" in section 16, "the" and "decide as" in
  section 11, and "and Main" in section 22. They go when those sections
  move.
