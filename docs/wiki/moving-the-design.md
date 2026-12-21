---
title: Moving the design into the wiki
summary: How a part of `docs/design.md` was moved into the wiki, how the last part left the file, how a list of what is not built becomes issues, how a page the map gives a later part is written, where a row of the map goes when its topic has another page, how a page too long is split, and where a dated decision waits for a page not written yet.
updated: 2026-12-21
---

## What it does

`docs/design.md` was moved into this wiki in 14 parts, one pull request
each (#221, parts #263 to #276). The rules of the move are in #221, under
"The rules, for any repo" and its Clarified section of 2026-12-15, and each
part's issue holds its own rows of the map Jacob approved. The design kept
that map at its top until the last part took it out (below). This page
holds what the parts found that those rules do not say, for a move like it.
What still points at the text a part moved, and how to find it, is on
[[repointing-citations]].

## Where the code is

- `docs/design.md`: the heading of each old section, with one line that
  names its pages.
- `docs/wiki/`: the pages each part makes, with one line each in `index.md`.
- The comments, design links and wiki pages that cite a section:
  [[repointing-citations]].

## How it works

**A page the map gives a later part.** A paragraph the map does not name,
such as one an issue added after 2026-12-15, goes to the page of its topic,
and the part adds its row to the map, even when an earlier part already put
its facts there: #271 gave "A question passed on" a row naming [[questions]].
When that page is one the map gives a later part, the part writes it with
only what moves now, and the later part fills it in, not over: #268 wrote
[[taskmaster]] with only the taskmaster's session, which #273 filled in, and
the map's rows for both parts name it. A page that is already there, made by
a librarian or by an earlier part, is filled in the same way: #268 filled in
[[asking-a-librarian]], which #332 added for #220, and #270 moved "A question
for a librarian" there. A fact an earlier part put on a page of another
topic moves to the page of its topic with the part that writes it, with its
Known debt, and leaves a line that links it: #270 moved "When a fix is due"
off [[hand-offs]] onto [[fixes-and-conflicts]], #272 the layout of a
brief and the agent bar's brief off [[roles]] onto [[briefs]], with three
entries of Known debt, #274 the agent bar's choices off
[[project-settings]] onto [[agent-bar]], and #275 selecting an issue off
[[issue-list]] onto [[issue-view]]. Either way, the part that writes a
page takes the entries waiting for it on [[waiting-decisions]] (below), and
the links to a fact that moved follow it ([[repointing-citations]]).

**A row of the map on a page of another topic.** A whole row is placed by
its topic as a paragraph is (#265's and #268's decisions, below): when the
map names one page and another already holds the row's topic and its code,
the row goes there and the map row says so. #275 put the project box, which
the map gave [[issue-list]], on [[projects-and-repos]], which held
`ProjectBox.tsx`. A row whose topic is the map's page stays there, also when
it shows somewhere else: #275 kept "What runs where" (#82), the mark on a
project's tab, on [[agents-pane]], since it is worked out from the agents
views. #495 split it off to [[project-activity]] when [[agents-pane]] had
passed 200 lines, and [[project-tabs]] links it.

**A page split off another.** When a page the map names would pass 200 lines,
the part splits it by topic, as #221's rules say, and the dated decisions
about the text that moves go with it, so each has one place: #269 split
[[hand-offs]] off [[reconciler]], and [[led-teams]] off [[taskmaster]] with
nine of its decisions; #271 [[request-command]] off [[requests]], and
[[chat-names]] off [[chats-and-talks]] with its two decisions; #272
[[role-files]] off [[roles]], and [[brief-values]] off [[briefs]]; #274
[[label-colours]] off [[colours-and-themes]], with its decision; #275
[[issue-list-fetch]] off [[issue-list]], with its decision. The links
on other pages to what moved follow it too ([[repointing-citations]]). A
page already past 200 lines that a part only cites, with no line added, is
left as it is (#270), and whoever next adds to it trims or splits it first:
[[led-teams]] (198 lines), [[questions]] (197), [[event-log]] (199),
and those under Known debt.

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

**The last part** (#276) took the map out of the design and left only the
title, one line that points at the wiki's index, and each old section's
heading with its one line. Each such line names all its pages on one line,
so the file stays under 100 lines: Prettier skips Markdown, so a long line
passes `format:check`. A section's sub-headings went with its text, so a
link to one, such as `design.md#the-taskmaster`, now lands on the top of
the file; the wiki's links to them were repointed first
([[repointing-citations]]). `CLAUDE.md` and the README then point at the
wiki only.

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

## Gotchas

- Before writing a page, search the sections not moved yet for its topic:
  one of them can hold some of its facts. Section 16 held the Rename field,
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
  "Requests", so #270 moves it; and [[asking-a-librarian]] named #272 and
  #273 for "A question librarian (#220)", which sits with The librarian, so
  #273 moves it.
- An issue can name the section a part moved from, even one written after
  the move: #290 asked to change decision 37 in `docs/design.md` after #263
  had moved it to [[decisions]]. The map at the top of the design says where
  it went, and the change belongs there.

## Known debt

- 2026-12-16 (#353): [[team-agent-starts]] (205 lines) and [[merge-gates]]
  (206) are past 200 lines. Whoever next adds to one splits it first
  (above). [[project-settings]] was 210 until #274 moved the agent bar's
  choices off it, and [[issue-list]] 204 until #275 moved selecting an issue
  and split the fetch off it.
