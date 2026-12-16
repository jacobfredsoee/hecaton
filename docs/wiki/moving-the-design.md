---
title: Moving the design into the wiki
summary: How a part of `docs/design.md` moves into the wiki, how a list of what is not built becomes issues, what to search for so nothing still cites the section it moved, how a page the map gives a later part is written, how a page too long is split, and where a dated decision waits for a page not written yet.
updated: 2026-12-16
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
  27 to sections 5 and 6, #266 the 23 to sections 7, 8, 10, 14 and 15,
  #267 the 3 to sections 18 and 20, #268 the 27 to section 9, #269 the 25
  to the first half of section 11, #270 the 17 to its second half, and #271
  the 12 to section 12. A plain citation, such as "(section 8)" or "section
  15" wrapped over two lines, has no link to repoint: rewrite it to link the
  page that holds the fact, as #266 did with four in sections 11 and 16.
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
app lists with `--all` (design section 9)." The `claude-code-*` pages had
such lines for section 9, which #268 repointed to its pages. A fact a new
page needs from a section not moved yet is linked the same way, with the
part that moves it: [[end-to-end-tests]] links section 16 for how the window
should look (#274, #275). The part that moves that section repoints them,
and the search above finds them.

**A page the map gives a later part.** A paragraph the map does not name,
such as one an issue added after 2026-12-15, goes to the page of its topic,
and the part adds its row to the map, even when an earlier part already put
its facts there: #271 gave "A question passed on" a row naming [[questions]].
When that page is one the map gives a later part, the part writes it with
only what moves now, and the later part fills it in, not over: #268 wrote
[[taskmaster]] with only the taskmaster's session, which #273 fills in, and
the map's rows for both parts name it. A page that is already there, made by
a librarian or by an earlier part, is filled in the same way: #268 filled in
[[asking-a-librarian]], which #332 added for #220, and #270 moved "A question
for a librarian" there. A fact an earlier part put on a page of another
topic moves to the page of its topic with the part that writes it, and
leaves a line that links it: #270 moved "When a fix is due" off
[[hand-offs]] onto [[fixes-and-conflicts]]. Either way, the part that writes
a page takes the entries waiting for it on [[waiting-decisions]] (below).

**A page split off another.** When a page the map names would pass 200 lines,
the part splits it by topic, as #221's rules say, and the dated decisions
about the text that moves go with it, so each has one place: #269 split
[[hand-offs]] off [[reconciler]], and [[led-teams]] off [[taskmaster]] with
nine of its decisions; #271 [[request-command]] off [[requests]], and
[[chat-names]] off [[chats-and-talks]] with its two decisions. A page already
past 200 lines that a part only cites, with no line added, is left as it is
(#270), and whoever next adds to it trims or splits it first: [[led-teams]]
(198 lines) by #273 or #276, and those under Known debt.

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
yet, the entry waits on [[waiting-decisions]], under the page it belongs on.
A part reads that page too: it puts each entry for a page it writes under
that page's Decisions as it stands, and takes it off the list.

## Decisions

- 2026-12-16 (#270): a page already past 200 lines that a part only cites
  is not split in that part. Ruled out: a split inside a move, which
  rewrites a page of another topic in a diff meant to move text.
- 2026-12-16 (#268): a paragraph the map puts on a page of another topic
  goes to the page of its topic, and the map row says so. The Known gap of
  section 9, a hand-off typed into a terminal that holds text you have not
  sent, went to [[typing-into-sessions]], not to [[models-and-effort]] as
  the map said. Ruled out: following the map, which put a fact about typing
  on the page about models.
- 2026-12-15 (#290): a dated decision whose topic page the move has not
  written yet waits under the page it belongs on, on a page the parts read:
  this one at first, [[waiting-decisions]] since this page passed 200 lines
  (#211). Ruled out: writing that page ahead of its part, which moves a
  piece of a section early; and dating it nowhere but in the row of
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
- Before writing a page, search the sections not moved yet for its topic:
  one of them can hold some of its facts. Section 16 holds the Rename field,
  **Open talk**, the order of Done and the agent bar's placeholders, all
  topics of section 9, and #268 found them only by searching the design.
  Link them with the part that moves them, as [[chats-and-talks]] does, and
  do not copy them.
- A section's paragraph names are the bold words that open each paragraph, as
  they were on 2026-12-15. The map uses them to name a part.
- A section two parts share is split at a named paragraph: section 11 at
  "Requests (#208)", before it #269, from it on #270. Which part moves a
  paragraph is settled only by where it sits in the design, so check a
  pointer that names the part: [[agent-session-state]] named #269 for why
  an unlisted session counts as gone, which sits under "Stuck (#88)", after
  "Requests", so #270 moves it.
- An issue can name the section a part moved from, even one written after
  the move: #290 asked to change decision 37 in `docs/design.md` after #263
  had moved it to [[decisions]]. The map at the top of the design says where
  it went, and the change belongs there.

## Known debt

- 2026-12-15 (#289, #294): the lines #265 and #266 split in
  `docs/design.md` leave short tails, such as "really", "librarian" and
  "**Refresh**. Nothing in the" in section 16, and "and Main" in section
  22. They go when those sections move. Section 11's went with #269.
- 2026-12-16 (#353): [[issue-list]] (204 lines), [[team-agent-starts]]
  (205), [[merge-gates]] (206) and [[project-settings]] (210) are past 200
  lines. Whoever next adds to one splits it first (above).
