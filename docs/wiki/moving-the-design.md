---
title: Moving the design into the wiki
summary: How a part of `docs/design.md` moves into the wiki, how a list of what is not built becomes issues, what to search for so nothing still cites the section it moved, and the dated decisions that wait for a page not written yet.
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
  27 to sections 5 and 6, #266 the 23 to sections 7, 8, 10, 14 and 15, and
  #267 the 3 to sections 18 and 20. A plain citation, such as "(section 8)"
  or "section 15" wrapped over two lines, has no link to repoint: rewrite it
  to link the page that holds the fact, as #266 did with four in sections 11
  and 16.
- **The wiki.** Pages that cite "design section N", such as a glossary row or
  a librarian's page made from another issue.

To find them all, search every file in the repo with
`git grep -nE "design sections?|sections? [0-9]+"`, then once more for lines
that end with "design" or "section", since the number is often on the next
line. "decision N" stays as it is: the numbers do not change, and
[[decisions]] keeps them. To check that a part is done, search for its own
numbers, allowing for a list such as "sections 11 and 19": #267 used
`git grep -nE "sections? [0-9, and]*(18|19|20|21)([^0-9]|$)"`.

**What a moved section concludes about the app.** When a moved paragraph ends
with what the app does about it ("So the app ...") and a section not moved yet
decides that, the new page keeps one line that points there, such as "So the
app lists with `--all` (design section 9)." The `claude-code-*` pages have
such lines for section 9. A fact a new page needs from a section not moved
yet is linked the same way, with the part that moves it: [[security]] links
section 9 for the rules of a name from **Rename** (#268), and
[[end-to-end-tests]] links section 16 for how the window should look (#274,
#275). The part that moves that section repoints them, and the search above
finds them.

**A list of what is not built** becomes issues, not a page, since the wiki
describes the present. #267 did this with section 21. What of an item is
built is already on the page of the code that builds it, so nothing of it
moves. What is not built becomes an issue labelled `idea`, after a search of
open and closed issues by title and by text, and the pull request body lists
each item with its issue. Each issue opens with "From section 21 of
`docs/design.md`, moved by #267.", has the item as its title and its text,
and says what of it is built already. The design did not say that: it was
found in the code and in the issues that built part of an item, such as #88
and #100. The section keeps its heading, with one line that links the issues
labelled `idea`. Its opening, which only pointed at section 22, was dropped,
since section 22 says that itself.

**A dated decision whose page is not written yet.** A change to a numbered
decision, and a decision made after the move began, is dated under Decisions
on its topic page ([[decisions]]). When the move has not written that page
yet, the entry waits here. The part that writes the page puts it under the
page's Decisions as it stands, and takes it off this list:

- For `sign-off.md` (#273):
  - 2026-12-15 (#290): decision 37 changed. In a team with a librarian, a
    finding about the wiki or the docs never requests changes of the worker,
    also one the change made untrue, unless the issue is itself about the wiki
    or the docs: it goes under "Wiki errors" in the reviewer's sign-off, and
    the librarian fixes it before the merge. On #287 a review that asked the
    worker for two wiki lines could not end: the worker leaves the wiki to the
    librarian, and the librarian starts only after the approval. On a head the
    librarian pushed, such a finding requests changes of the librarian as
    usual. Ruled out: "never requests changes" alone, which also stopped the
    review of the librarian's push; and a change to the filing bar of the
    `reviewing` skill, which would have reached teams without a librarian.
  - 2026-12-15 (#311): the reviewer's rule for the checks on a head the
    librarian pushed is a bullet of its Sign-off section, not of its role
    file, so a reviewer in a team without a librarian reads nothing about
    one. Without it, a reviewer would request changes on every push of only
    the docs, since no checks ran on that head. Ruled out: "no check reads
    them" in that bullet, since the built-in roles serve every project and
    another repo's checks may read its docs.
  - 2026-12-15 (#311): an issue whose "What to build" names a doc outside
    the wiki, such as `CLAUDE.md` or a section of `docs/design.md` not moved
    yet, is about that doc, so the worker changes it in its pull request. The
    wiki stays the librarian's. #311 named both, and the reviewer approved
    the worker's change to them. Ruled out: leaving them to the librarian, as
    the worker's brief does with the docs of an issue not about them.
- For `worker.md` (#273), which `reviewer.md` and `librarian.md` link:
  - 2026-12-15 (#311): only the worker runs the pre-PR checks, before every
    push, and names on the pull request the checks and the head commit they
    passed on. The reviewer checks that word for the head it reviews and
    requests changes when it is missing or a check failed. The librarian runs
    them only before a push that merges the default branch, which brings code
    in, and says which passed. Jacob decided it: the worker writes the code,
    and the reviewer and the librarian running the full checks, end-to-end
    tests included, slowed every team and added no gate. Ruled out: the
    reviewer and the librarian running them too, and the librarian running
    none at all, which left the code of its merge unchecked.
- For `wiki.md` (#276):
  - 2026-12-15 (#290): a page points at code by file and by function, type
    or constant, never by line number. A line number goes stale with any
    change to the file, so almost every merge left a wiki line untrue. Ruled
    out: rewriting the line numbers already in the wiki in #290. The
    librarian takes them out as it touches each page.

## Decisions

- 2026-12-15 (#290): a dated decision whose topic page the move has not
  written yet waits on this page, under the page it belongs on, since the
  parts read this page. Ruled out: writing that page ahead of its part, which
  moves a piece of a section early; and dating it nowhere but in the row of
  [[decisions]], where the date and what was ruled out are lost.

- 2026-12-15 (#267): one `idea` issue for each item of section 21, even where
  an item names two things, such as "Start a fix" with "rebuild from
  scratch", or other forges with Windows and a signed build. Splitting an
  idea is the planner's work when it is planned (decision 32, see
  [[decisions]]). Ruled out: splitting the items during the move.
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
- A section's paragraph names are the bold words that open each paragraph, as
  they were on 2026-12-15. The map uses them to name a part.
- An issue can name the section a part moved from, even one written after
  the move: #290 asked to change decision 37 in `docs/design.md` after #263
  had moved it to [[decisions]]. The map at the top of the design says where
  it went, and the change belongs there.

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
