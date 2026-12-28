---
title: The wiki
summary: Where a repo's knowledge lives and who changes it, what goes in the wiki and what stays in `CLAUDE.md`, other docs and Claude's memory, the shape of a page, the rules that keep it small and true, Known debt, how a wiki starts, several repos, and how this one was moved from `docs/design.md`.
updated: 2026-12-28
---

## What it does

A repo's knowledge lives in a wiki in the repo: linked Markdown pages in
`docs/wiki/`, or in the folder the project's settings name (decision 36, see
[[decisions]], and [[project-settings]]). It holds how things work, where
the code is, why it is that way, the project's words and what to watch out
for. It is written for agents, which read it before they search the code or
ask, and a person can read it too. A project of several repos has a wiki in
each repo, about that repo.

As part of an issue only the librarian writes it, in the issue's own pull
request, which the reviewer reviews (decision 37, [[librarian]]). Every
agent with a role reads it: its brief points at the index ([[briefs]]). An
issue that is about the wiki, such as moving a document into it, is the
worker's work like any other.

The rules on this page are written for a session in the `hecaton:wiki`
skill, which the librarian loads ([[shipped-skills]]).

## Where the code is

- `docs/wiki/`: this repo's wiki, with `index.md`, [[glossary]] and
  [[decisions]].
- `resources/skills/wiki/SKILL.md`: the `wiki` skill, these rules for a
  session.
- `src/main/roles/wiki.ts`: `checkWikiFolder` and `wikiFolderOf`, the
  folder from a project's settings; `wikiIndexPaths` and `findWikiIndexes`,
  the indexes a brief points at. `src/shared/projects.ts`:
  `DEFAULT_WIKI_FOLDER`.
- `src/main/roles/render.ts`: `wikiParagraph`, the Wiki paragraph of a brief
  ([[briefs]]).
- `src/main/pairs/conflicts.ts`: `isDoc`, which counts the wiki folder as
  docs when a conflict is worked out ([[fixes-and-conflicts]]).
- `resources/roles/librarian.md`: the librarian's brief, which keeps the
  wiki the way the skill says ([[librarian]]).
- Tests: the wiki skill's `describe` in `src/main/roles/builtin.test.ts`,
  and `src/main/roles/wiki.test.ts`.

## How it works

**What goes where.**

| Where | What | Who changes it |
| --- | --- | --- |
| `CLAUDE.md` | The short rules every session must follow, and one line that points at the wiki's index. | You, through issues. The librarian only corrects a rule that a pull request made false. |
| The wiki | How things work, where they are, why they are that way, the project's words, what to watch out for. | The librarian. Everyone reads it. |
| Other docs in the repo, such as the README | They stay where they are. The wiki links to them and does not copy them. | The librarian keeps them current. An issue that is itself about one is the worker's ([[sign-off]], #311). |
| Claude's memory | Yours, per computer, across repos. | Never the librarian. |

**Its shape.**

- `index.md` is the map: one line per page, with what it holds. An agent
  reads the index and opens the few pages it needs.
- One topic per page, in a file named after the topic in lower-case words
  with dashes, such as `merge-gates.md`. A page starts with frontmatter of
  `title`, `summary` and `updated`, and has six headings in this order:
  What it does, Where the code is, How it works, Decisions, Gotchas and
  Known debt. A heading with nothing under it says "Nothing yet."
- An entry under Decisions has its date, its issue, the decision with its
  reason, and what was ruled out. A numbered decision is cited by its
  number, such as "decision 36, see [[decisions]]", and not repeated.
- [[glossary]] holds the project's words: one term for one thing.
- Pages link to each other by file name in double square brackets, such as
  [[glossary]]. Obsidian can open the folder as a vault; nothing depends on
  it.

**How it stays small and true.**

- It describes the present. The past is in each page's Decisions: why
  something is the way it is. There is no changelog and no page per issue;
  git and GitHub hold those.
- Rewrite, do not append: a change in how something works rewrites that
  part of its page.
- One fact has one place, and other pages link to it.
- Whoever changes a page checks it against the code, and corrects or removes
  what is no longer true.
- A page points at code by name, the file and the function, type or
  constant, never by line number (#290, below).
- A page that grows past about 200 lines is split, and each part gets its
  line in the index.

**Known debt.** The reviewer's nits and the debt it saw are not issues
(decision 38). The librarian files each under Known debt on the page of
that part of the code, with the date and the pull request ([[sign-off]]).
To clear it, you start a planner from the agent bar and have it turn an
area's debt into issues ([[planner]]). The librarian of the issue that fixes
one removes its note.

**How a wiki starts.** The first time a librarian needs the wiki and does not
find it, it creates it: `index.md`, `glossary.md` and the pages for what its
issue touched, with short entries drawn from `CLAUDE.md`, the README and the
docs there are, and one line in `CLAUDE.md` that points at the index. It
grows from there, issue by issue. Moving a large existing document into the
wiki is not the librarian's: it is an issue of its own, for the worker
(decision 37).

**Several repos.** The librarian reads the wiki of every repo of its
project, since a change in one can rest on another, and writes only in the
repo of its issue. A brief points at the index of each repo that has one
([[briefs]]).

**A question.** A librarian started from the agent bar, or for a question of
a led team, answers from the wiki, the code and their history, and changes
nothing. An answer worth keeping becomes a small documentation issue, so
the wiki changes only through a reviewed pull request ([[librarian]],
[[question-librarian]]).

**This wiki** was moved from `docs/design.md`, the design written before the
librarian existed, in 14 parts (#221, #263 to #276). The design now keeps
only the heading of each old section, with one line that names its pages,
so a link to it still lands ([[moving-the-design]]).

## Decisions

- 2026-12-15 (#290): a page points at code by file and by function, type or
  constant, never by line number. A line number goes stale with any change
  to the file, so almost every merge left a wiki line untrue. Ruled out:
  rewriting the line numbers already in the wiki in #290. The librarian
  takes them out as it touches each page.

## Gotchas

- Markdown in `resources/`, such as a role file or a skill, is code, not a
  doc: the tests read it, and it is the worker's. A doc is a file in the
  wiki folder or in `docs/`, or a Markdown file in the repo's top folder
  ([[fixes-and-conflicts]]).

## Known debt

- 2026-12-15 (#290): one page still points at code by line number, in an
  entry under its Known debt: [[new-team-agent]]. It goes when the librarian
  next touches that page.
