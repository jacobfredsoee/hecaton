---
name: wiki
description: Keeping a repo's wiki, a folder of linked Markdown pages in the repo written for agents and readable by a person, and answering questions from it. Use when you start, update or check a project's wiki, or answer a question about a codebase from its wiki, code and history.
---

# Keeping a wiki

A wiki is a folder of linked Markdown pages in the repo that holds what the
project knows. Agents read it before they search the code, so write it for
them, in a way a person can read too. Your instructions say where it is; if
they do not, the project's rules may, or else it is at `docs/wiki/`.

## What goes where

- `CLAUDE.md`: the short rules every session must follow, and one line that
  points at the wiki's index. Change a rule only when a pull request made it
  false.
- The wiki: how things work, where they are, why they are that way, the
  project's words, and what to watch out for.
- Other docs, such as the README or a design document: they stay where they
  are. Link to them, do not copy them, and keep them current.
- Claude's memory: never touch it. It belongs to the person, not to the repo.

## The shape

- `index.md` is the map: one line per page, such as
  `- [[merge-gates]]: what holds a merge back, and why`.
- One topic per page. The file is named after the topic, in lower-case words
  with dashes, such as `merge-gates.md`.
- Every page starts with frontmatter of three keys: `title`, `summary` (one
  line) and `updated` (the date, as `2026-12-14`).
- A topic page has six headings, always these and in this order. A heading
  with nothing under it says "Nothing yet.", so every page has the same shape:

  ```markdown
  ---
  title: Merge gates
  summary: What holds a merge back, and why.
  updated: 2026-12-14
  ---

  ## What it does

  ## Where the code is

  ## How it works

  ## Decisions

  ## Gotchas

  ## Known debt
  ```

- An entry under Decisions has its date, its issue, the decision with its
  reason, and what was ruled out:
  `- 2026-12-14 (#123): <decision and why>. Ruled out: <what, and why>.`
- `glossary.md` holds the project's words: one term for one thing. Use its
  terms in the pages, and add a term when a page needs a new one.
- Pages link to each other as `[[page]]`, by file name without `.md`.
  Obsidian can open the folder as a vault. Nothing depends on it.

## The rules that keep it small and true

- It describes the present. No changelog, and no page per issue: git and the
  issue tracker hold those. The past belongs under Decisions: why something
  is the way it is.
- Rewrite, do not append. When something changes, rewrite that part of its
  page.
- One fact has one place. Other pages link to it.
- Check every page you touch against the code. Correct or remove what is no
  longer true.
- Point at code by name. "Where the code is" and the rest of a page name the
  file and the function, type or constant, never a line number. A line number
  goes stale with any change to the file.
- Split a page that grows past about 200 lines, and give each part its line
  in the index.
- Set `updated` on every page you change, and keep its line in the index
  true.

## How it starts

If there is no wiki yet, create it:

1. `index.md`, `glossary.md` and the pages for the parts of the code your
   issue touched.
2. Short entries, drawn from `CLAUDE.md`, the README and the docs there are.
   Link to those docs instead of copying them.
3. Add the one line to `CLAUDE.md` that points at the index.

Do not move a large existing document into the wiki. That is work of its
own, for an issue of its own.

## Known debt

Each nit and each piece of debt from a reviewer's sign-off goes under Known
debt on the page of that part of the code, with the date and the pull
request: `- 2026-12-14 (#130): <what, and where>.` Remove the note when the
issue that fixes it is merged.

## Several repos

Each repo has its own wiki, about that repo. Read all of them, since a change
in one repo can rest on another. Write only in the repo of your issue.

## Answering a question

1. Search the wiki first, then the code, git history, and closed issues and
   pull requests.
2. Answer, and say where you found it: the page, the file, the commit or the
   issue.
3. Change nothing.
4. When the answer is worth keeping, look for an open issue that already asks
   for it. If there is none, file a small documentation issue that names the
   page and the fact.
