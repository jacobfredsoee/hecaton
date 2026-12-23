---
title: Briefs
summary: The brief an agent with a role starts with: what it holds and leaves to skills, how it is filled in, its layout, the brief built for the agent bar, the Wiki and Skills paragraphs the app adds, and the naming part that ends it.
updated: 2026-12-23
---

## What it does

A brief is the text an agent with a role starts with, filled in for its
session and passed with `--append-system-prompt-file` ([[agent-start]]). It
holds the role's protocol with the app: who it is, its steps, the report
command, the lines the app types, whom it asks and where the wiki is. The
craft, how to do the work well, is in the skills it names (#203, decision
40, see [[decisions]], and [[skills]]). Project conventions are not in it
either: a session starts in the base folder and reads `CLAUDE.md` and memory
as usual.

A role file's brief ([[role-files]]) has placeholders, written `{{name}}`,
which the app fills in with values for each session ([[brief-values]]).
After the brief's own text the app adds up to three paragraphs: Sign-off,
Wiki and Skills, and then the naming part, `## Your name`, with which the
agent names itself (#532, [[chat-name-command]]). A chat, a talk and an explainer
have no role and get no brief of this kind: their brief is only how they
name themselves. The built-in roles' steps are on their pages,
[[taskmaster]], [[planner]], [[worker]], [[reviewer]] and [[librarian]], and
the Sign-off paragraph on [[sign-off]].

## Where the code is

- `src/main/roles/render.ts`: `renderBrief` fills in a brief and adds the
  paragraphs, which `signOffParagraph`, `wikiParagraph` and
  `skillsParagraph` write; `MissingValuesError`.
- `src/main/roles/bar-brief.ts`: `barBrief`, `builtBarBrief`, `barFiles`
  and `questionBrief`, and the private `withNaming`, which adds the naming
  part. `src/main/sessions/chat-names.ts`: `namingPart`, that part.
- `src/main/roles/model.ts`: `chooseSkills`. `src/main/roles/wiki.ts`:
  `wikiIndexPaths` and `findWikiIndexes`. `src/main/roles/sign-off.ts`:
  `chooseSignOff`. `src/main/roles/builtin.ts`: `writeBrief`.
- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`: the private
  `writeAgentBrief`, `writeNamedBrief` and `wikiIndexes`, for a team's agent
  ([[agent-start]]).
  `src/main/sessions/agents.ts`: `newRoleAgent`, for the agent bar.
- `resources/roles/`: the built-in briefs, below each role's facts.
- Tests: `src/main/roles/render.test.ts`, `bar-brief.test.ts`,
  `wiki.test.ts`, `model.test.ts`, and `builtin.test.ts` with the snapshots
  of the built-in briefs in `__snapshots__/builtin.test.ts.snap`;
  `src/main/sessions/chat-names.test.ts` for the naming part.

## How it works

**Filling in.** `renderBrief` reads the brief once and puts each value in as
data, so a value cannot add a placeholder:

- Every placeholder needs a value. A missing one is an error, never an empty
  gap: "The brief for worker needs a value for {{request}}." The start fails.
- Each value goes in as one line of plain text: a line break becomes a space
  and control characters are removed. A value at the start of a line that
  could read as Markdown, such as `#`, `-`, `>` or `1.`, gets a backslash in
  front. So text from GitHub cannot start a heading, a list or a code block.

**The layout.** A built-in role's brief opens with `# You are the <role>`,
who the agent is and the issue's facts. Then come `## Reporting`, with the
report command, `## Steps` and `## Rules`. The librarian has
`## What you may change` and `## How` before `## Reporting`, the planner
`## At the round limit` between its steps and its rules, and the taskmaster
(#211) `## Your three commands`, with the report, request and status
commands, in place of `## Reporting`. The steps are numbered from 1 at
column 0, one after another, and every other line of a step, code blocks
included, is indented three spaces. After the brief's own text `renderBrief`
adds `## Sign-off`, `## Wiki` and `## Skills`, in that order, each only when
it applies: a block of more than one line cannot come in through a
placeholder. Last, outside `renderBrief`, the app adds `## Your name`
(`namingPart`) to every brief: `writeNamedBrief` for every agent of a team,
and `withNaming` for an agent from the bar. A brief written for an agent
from before #532, which has no key for its name file, gets none.

**The agent bar's brief** (#201, `barBrief`). An agent started from the
agent bar ([[roles]]) has no issue, so it does not get its role's brief on
an issue:

- A role with a step, a project role too (#533), gets a brief the app builds
  (`builtBarBrief`), filled in like any other: its title and description;
  that there is no issue and no path, so no pull request to open or review,
  nothing to report and no hand-off, and that you talk to it directly; the
  project's name, base folder and repos; and `## Changing files`. It says
  "Run no report command, and wait for no line from the app: the one
  command of the app you run is the one under "Your name", which names
  you." (`startedFromBar`). Nothing of its role file's brief is used, so a
  role file keeps one brief, the one for an issue.
- A role with no step, which is every role of yours, starts on its own brief
  with the project's three values. One with `read-only-from-bar` gets
  `## Changing files` after it.
- What it may do with files is one value, `barFiles`, from the facts and
  never the name: it may change them (`edits-files: true`), it may not, or,
  with `read-only-from-bar` (#214), "You are here to answer questions. Change
  no files, and do not commit or push." The brief states it; the app does
  not enforce it.
- The Wiki and Skills paragraphs follow, with no Sign-off, then the naming
  part. A question librarian's brief (#220) is built the same way,
  read-only, for its question ([[asking-a-librarian]]), by `questionBrief`,
  which adds no naming part: `writeNamedBrief` adds it, as for every agent
  of a team.

**The Wiki paragraph** (#214, decision 36). When it writes a brief, the app
looks for `index.md` in the wiki folder ([[project-settings]]) of each repo
of the project (`wikiIndexPaths`): for the repo of the agent's issue in the
team's checkout, the copy the agent works in; for the other repos, and for
an agent with no checkout, in the repo's own folder. Where it finds one
(`findWikiIndexes`, with the service's `fileExists`), the brief gets this,
shown here as an indented code block, so that a search for `^## ` finds
only the six headings of this page:

    ## Wiki

    This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.

    - fredsoe-io/app: `/code/app/.claude/worktrees/hecaton-1/docs/wiki/index.md`

with one line per index found, in the project's order. Where it finds none,
the brief says nothing about a wiki. The paths come from the project's
registry and its settings; nothing from GitHub goes in.

**The Skills paragraph** (#196, #202). `chooseSkills` gives the skills a role
uses in a project: its own first, then the project's more skills for it
([[project-settings]]), each name once. A role with neither gets no
paragraph. Every brief of a role takes its list from it: a team's agent at
its start and when started again, with the project's skills as they are
then, and an agent from the agent bar.

    ## Skills

    This role uses these Claude Code skills: `hecaton:implementing`.
    Load each of them with the Skill tool before you start, and follow them where they apply.

Each name is in backticks, and a skill's name allows no backtick, space or
line break (`SKILL_NAME`), so none can break out of the paragraph. A saved
name that breaks the rule, from a hand edit of `projects.json`, is left out.

**A running agent keeps the brief it started with.** The settings say
"Changes apply to teams started afterwards." Restart on another model
resumes on that brief too ([[agent-start]]).

## Decisions

Nothing yet. The numbered ones are 36, the Wiki paragraph, and 40, the
protocol in the brief and the craft in skills ([[decisions]]). Why what
differs by team is a value is on [[brief-values]].

## Gotchas

- A test reads one step of a brief with `stepOf`, which relies on the
  layout above: a step numbered at column 0 and its other lines indented
  three spaces ([[skill-and-brief-tests]]).
- Skills no longer ends a brief: the naming part does. The end-to-end specs
  that check how a brief ends, `agent-bar.spec.ts`, `more-skills.spec.ts`,
  `planner.spec.ts` and `skills.spec.ts`, read it up to the naming part with
  `beforeNaming` in `e2e/pair-setup.ts` (#532).

## Known debt

- 2026-12-16 (#328): step 9 of the taskmaster's brief,
  `resources/roles/taskmaster.md`, quotes the after step's line with
  "librarian", but the app words it from the role at `after`
  (`afterStepLine` in `src/main/roles/builtin.ts`). Since #222 the two
  differ when the taskmaster has picked a project role at `after`
  ([[lead-pick]]).
- 2026-12-15 (#321): step 7 of the worker's brief,
  `resources/roles/worker.md`, quotes only the round-limit form of the
  planner's line, with the latest review. The form without it, which the
  worker gets after a planning round the taskmaster began (#212), explains
  itself.
- 2026-12-15 (#313): when the pre-PR checks fail after the librarian merges
  the default branch, in step 7 of `resources/roles/librarian.md`, its brief
  says nothing specific, only the Rules' `failed`, and the librarian changes
  no code. That was so before #311, which made this the one push where it
  runs the checks.
