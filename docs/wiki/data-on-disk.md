---
title: Data on disk
summary: The app's data folder, the two of them, every file in it, how each is written and read, and how `projects.json` reads a file an older or newer build wrote.
updated: 2026-12-16
---

## What it does

Everything the app keeps lives in its data folder, under Electron's user data
folder: `~/Library/Application Support/Hecaton/` on macOS. Nothing is written
into a project except the worktrees in `.claude/worktrees/` and one line in
the repo's local git exclude file that hides them: see [[checkout-slots]].

**Two data folders (#71).** The installed app uses `Hecaton/`. A run from the
source folder, such as `npm run dev`, uses its own, `Hecaton Dev/`, next to
it. So while the installed app runs agents that build Hecaton itself, a run
from the source never sees its projects or teams, and never takes its
single-instance lock, which is per data folder. A folder given with
`--user-data-dir` always wins, as the end-to-end tests do.

## Where the code is

- `src/main/platform/paths.ts`: `appPaths(root)` names every file and folder
  below. `safeId` refuses an id that could leave the folder.
  `sourceRunDataFolder` picks `Hecaton Dev`.
- `src/main/index.ts`: sets the data folder before anything reads it, and
  before the single-instance lock.
- `src/main/platform/files.ts`: `writePrivateFile`, `appendPrivateFile`,
  `ensurePrivateDir` and `readJsonOrSetAside`.
- The store of each file, such as `ProjectStore` in
  `src/main/projects/store.ts`, `PairStore` in `src/main/pairs/record.ts` and
  the slots in `src/main/checkouts/slots.ts`.
- `src/cli/`: the report and request commands append to a team's event log,
  `statusline.ts` writes `usage/` and `chat-name.ts` writes `chat-names/`.
- `src/main/events/log.ts`: reads, follows and appends to an event log, and
  `inTimeOrder` puts a team's events in the order they happened.

## How it works

**The files**, by path inside the data folder:

| Path | What it holds |
| --- | --- |
| `projects.json` | The registry: the selected project, and per project its base folder, the repos found and those that could not be used, its settings ([[project-settings]]), the issue list's label filter ([[label-filter]]) and the agent bar's choices. The order of `projects` is the tab order (#183): a new project goes at the end, and removing one leaves the others in their order. `roleSwitchesSaved` says whether the projects in it have saved the role switches they had before #326; see "Older and newer files" below. |
| `layout.json` | The window's layout (#75, #126): the widths of the agents pane and the issue list, and whether the project box on top of the issue list is open. One for the whole app. No file, or no boolean for the box, is collapsed. |
| `keep-awake.json` | Whether the keep-awake toggle is on, `{ "version": 1, "on": true }`. One for the whole app. No file is off. See [[keep-awake]]. |
| `appearance.json` | The appearance from View > Appearance (#157) or the appearance switch (#163), `{ "version": 1, "appearance": "light" }`: `system`, `light` or `dark`. One for the whole app. No file is `system`, which follows the Mac. |
| `pairs/<project-id>.json` | The project's team records, queued teams and teams that clarify among them. See [[team-records]]. |
| `events/<project-id>/<pair-id>.jsonl` | One event log per team. |
| `slots/<project-id>.json` | The checkout slots of each repo: path, kind, the team that holds it and its branch. |
| `agents/<project-id>.json` | What the app started outside a team: the agents started from the agent bar with a role (#201), with session, role, title, number, model and effort; each chat, by session, with the model and effort it was started on, the name you gave it (#115), and since #144 the key of its name file and the name it gave itself, kept apart from yours; the talks about issues (#123), with session, name, issue, start, model and effort; and when the app saw each of them stop (#150), since Claude Code's listing has no stop time and Done is sorted by it. |
| `chat-names/<key>.json` | The name a chat last gave itself (#144), `{ "name": "..." }`, written by the chat-name command. One per chat started since #144, by a random key of 32 hex characters. The app reads it into `agents/<project-id>.json` and deletes it when the chat is removed. |
| `usage/<session-id>.json` | What a session's status line last saw: the time, the five-hour and seven-day windows, and the model and effort it runs. Deleted after eight days. |
| `briefs/<project-id>/<pair-id>-<agent-id>.md` | A team agent's filled-in brief, passed with `--append-system-prompt-file` ([[agent-start]]). An agent started from the agent bar, and a chat (#144), has `briefs/<project-id>/<session-name>.md`. |
| `teams/<project-id>/<pair-id>/` | The team's own folder (#208), made when the team starts, a team that clarifies its issue too. It stays when the team ends, as its event log does. |
| `teams/.../messages/<number>-<from>-to-<to>.md` | A message file (#209): an answer, or a question for a librarian (#220). See "Message files" below. |
| `teams/.../status.json` | Where the team's issue stands (#210), for the status command. See [[status-command]]. |
| `roles/` | Your own role files, with the example the app puts there ([[roles]]). |
| `logs/` | Named in `appPaths`, but nothing writes it: the app logs to the console. |

**Message files.** An answer from one agent of a team to another's question,
such as `001-taskmaster-1-to-worker-1.md`, or a question the taskmaster asks
a librarian (#220), such as `001-taskmaster-1-to-librarian-q1.md`
([[asking-a-librarian]]). They are numbered per team from `001`, after every
file the log says was saved (`nextMessageNumber`): an app `request-done`
whose `message` is a message file's name. A file holds who it is from and
to, with their roles, the time of the request that sent it and, for an
answer, the question it answers, each on a line of its own, then a `---`
line and the text as the agent gave it. A question's file has no
`Question:` line: its text is the question. The app writes a file once and
never changes it, and it stays when the team ends. How an answer is made and delivered is in
[`docs/design.md`](../design.md#11-pair-lifecycle), section 11, until #270
moves it.

**Written for you only.** Files are created with mode `0600` and folders with
`0700`. Review tokens are never stored: a project setting holds the path to
a token file. An agent's report token is in its team's record
([[team-records]]): it guards against mistakes and is not a secret.

**Written atomically.** Every JSON file is written whole to a temporary file,
then renamed over the old one, so a reader sees the old content or the new.
The event logs are appended to, one write per line.

**The order of an event log (#261).** Each writer stamps a line's
time before it appends the line, and every agent of a team and the app write
to one log, so its lines can be out of order. The app's `planning-started`,
for one, is stamped before the planner starts and appended after. The app
puts a log in time order by one rule: the time each line was made decides,
and lines with the same time keep their order in the log. `inTimeOrder` in
`src/main/events/log.ts` is the one place the rule lives. It returns a sorted
copy. The decisions that put the log in time order call it and then
filter for themselves: `describePair`, the Approved gate (`approved` in
`gates.ts`), `decideTeam`, `decideRequests` and `openQuestion`
(`requests.ts`), `beforeStep` and `decideSilentLead` (`lead.ts`),
`teamQuestions` (`questions.ts`, #213), and `questionLibrarians`
(`librarian.ts`, #220).

Two readers go by the order of the file instead, on purpose. `owedRedo` in
`src/main/pairs/hold.ts`, the redo owed after a conflict in code and in docs
(#218), is read in the order of the file so it holds across a restart, and
`mergeHold` and the redo in `decideTeam` take it from there. The log reader's
own `LogState` in `src/main/events/log.ts` takes the first accepted
`pr-opened` in the file as the agent that may report `signed-off` (#215).

**Read with care.** A JSON file that cannot be read when the app starts is
moved aside to `<file>.broken-<time>` and reported, never silently replaced.
The app then starts with an empty one. A missing file is the default.

**Older and newer files.** `projects.json` is read through zod schemas,
`registrySchema`, `projectSchema` and `settingsSchema` in
`src/main/projects/store.ts`. A key the file does not have gets the schema's
default, so a file an older build wrote reads as it did then, plus the
defaults of what it lacks, such as `gates` (#197) and `wikiFolder` (#214)
([[project-settings]]). A key the schema does not know is dropped on reading
(a zod object strips it) and is gone from the file at the next write, so an
older build forgets what a newer one added. Only `agentChoices` keeps keys it
does not know. A `version` other than `1` fails the schema, and the file is
set aside as broken, so `version` stays `1` while builds still read each
other's files.

So a change that must run once against an older file is a flag with a
default, not a new `version`. The one so far is `roleSwitchesSaved` in
`projects.json` (#326, [[project-settings]]): missing, it reads as `false`,
and the first load writes the role switches of every project in the file and
sets it to `true`. With no file, the store starts with it `true`, as there
is no older project. A downgrade drops the flag, so going back and forth runs
the save once more. That only writes the old default for a role with nothing
saved, so it is harmless.

## Decisions

- 2026-12-15 (#261): the order of a team's events is one pure function,
  `inTimeOrder`, next to `TeamEvent` in `src/main/events/log.ts`, so a change
  to the rule, such as the tie-break or a time that cannot be parsed, is made
  once and not in each of the five decisions that copied it. Lines with the
  same time keep their log order because `Array.prototype.sort` is stable, and
  a test pins it. Ruled out: a tie-break on each line's index, which the
  stable sort makes unneeded; a filter or "latest only" option on the
  function, since its callers filter for different reasons; and a place in
  `pairs/`, away from the type it orders.
- 2026-12-16 (#326): the one-time save of the role switches is a flag in
  `projects.json`, `roleSwitchesSaved`, read as `false` when it is missing.
  Ruled out: `version: 2`, since `registrySchema` takes `version` as the
  literal `1`, so an older build would set the whole file aside as broken.
  The save at load is written without `projects.changed`, as the rest of a
  load is: `ProjectStore`'s `save()` became `write()` and the announcement,
  and `load()` calls `write()` alone. Announcing would have set off the
  reconciler and an issue fetch from inside `load()`.

## Gotchas

- A team's events reach a decision in the order of the file. A decision that
  needs the order they happened in puts them in it with `inTimeOrder`, and
  filtering before or after it gives the same result, since a filter keeps
  the order it is given. Do not move `owedRedo` or the first `pr-opened` to
  time order in passing: it changes what the redo, the merge hold and the
  sign-off do, so it is a change to the code for an issue of its own.
- Two agents can send an answer, with the request command: the role that
  leads an issue, the taskmaster, when another agent of its team asked it a
  question (#213, [[questions]]); and a question librarian, once, to the
  taskmaster that asked it (#220, [[asking-a-librarian]]). Your own roles
  cannot have a step, so only a team led by a taskmaster writes message
  files.
- A value that does not fit is not always a broken file: the agent bar's
  choices and the wiki folder read a bad value as Default
  ([[project-settings]]), and `layout.json` keeps its widths within the
  limits.

## Known debt

- 2026-12-15 (#289): `ProjectStore.load` in `src/main/projects/store.ts`
  sets a broken `projects.json` aside with its own copy of what
  `readJsonOrSetAside` does, so a change to the rule is made in both. Two
  copies, so nothing is filed.
- 2026-12-15 (#289): `logsDir` in `appPaths`, in
  `src/main/platform/paths.ts`, names `logs/`, which nothing writes.
- 2026-12-15 (#289): one line of the opening comment of
  `src/main/pairs/messages.ts` runs to 82 characters, past the 80 it wraps
  at.
- 2026-12-15 (#292): `inTimeOrder` in `src/main/events/log.ts` compares
  times with `localeCompare`, as the five copies it replaced did. A plain
  string comparison of the ISO times would say the same without locale
  collation. Every time has one format, so the order is right today, and the
  change was left out because it changes behaviour.
