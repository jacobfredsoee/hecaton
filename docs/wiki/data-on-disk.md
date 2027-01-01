---
title: Data on disk
summary: The app's data folder, the two of them, every file in it, how each is written and read, the one reader and one writer of the data files, and how `projects.json` reads a file an older or newer build wrote.
updated: 2027-01-01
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
  below, including `rolesDir`, the roles folder, which `src/main/index.ts`
  hands to `RoleLibrary` and to the Open roles folder action instead of
  joining `roles` itself. `safeId` refuses an id that could leave the
  folder. `sourceRunDataFolder` picks `Hecaton Dev`.
- `src/main/index.ts`: sets the data folder before anything reads it, and
  before the single-instance lock.
- `src/main/platform/files.ts`: `writePrivateFile`, `appendPrivateFile` and
  `ensurePrivateDir`, the one reader and the one writer of the data files,
  `readJsonOrSetAside` and `jsonFileWriter`, and `fileExists`, the one check
  that a path is there.
- The store of each data file, which reads it with `readJsonOrSetAside` and
  its schema and holds its writer as `writeFile`: `ProjectStore` in
  `src/main/projects/store.ts`, `PairStore` in `src/main/pairs/record.ts`,
  `SlotManager` in `src/main/checkouts/slots.ts`, `LayoutStore` in
  `src/main/layout/store.ts`, `AppearanceStore` in
  `src/main/appearance/store.ts` and `KeepAwakeService` in
  `src/main/keep-awake/service.ts`. `RoleAgentStore` in
  `src/main/sessions/role-agents.ts` holds one writer per project file, in
  its `writers` map.
- `src/cli/`: the report and request commands append to a team's event log,
  `statusline.ts` writes `usage/` and `chat-name.ts` writes `chat-names/`.
- `src/main/events/log.ts`: reads, follows and appends to an event log
  ([[event-log]]).

## How it works

**The files**, by path inside the data folder:

| Path | What it holds |
| --- | --- |
| `projects.json` | The registry: the selected project, and per project its base folder, the repos found and those that could not be used, its settings ([[project-settings]]), the paths of the role files it loaded among them ([[role-packs]]), the issue list's label filter ([[label-filter]]) and the agent bar's choices ([[agent-bar]]). The order of `projects` is the tab order (#183): a new project goes at the end, and removing one leaves the others in their order. `roleSwitchesSaved` says whether the projects in it have saved the role switches they had before #326, and `needsJacobReplaced` whether `needs:jacob` was replaced with `needs:human` in their labels (#552); see "Older and newer files" below. |
| `layout.json` | The window's layout (#75, #126, #522): the widths of the agents pane and the issue list, the largest height of the strip under a team agent's terminal (`stripHeight`, [[pane-sizes]]), and whether the project box on top of the issue list is open. One for the whole app. No file, or no boolean for the box, is collapsed; no file, or no number for the strip, is its default height, 240 px. See [[kept-layout]]. |
| `keep-awake.json` | Whether the keep-awake toggle is on, `{ "version": 1, "on": true }`. One for the whole app. No file is off. See [[keep-awake]]. |
| `appearance.json` | The appearance from View > Appearance (#157) or the appearance switch (#163), `{ "version": 1, "appearance": "light" }`: `system`, `light` or `dark`. One for the whole app. No file is `system`, which follows the Mac. |
| `pairs/<project-id>.json` | The project's team records, queued teams and teams that clarify among them ([[team-records]]), and `takenOut`, the keys of the issues you took out of auto queue (#430, [[auto-queue]]). A file written before #430 has no `takenOut`, and reads as an empty list. |
| `events/<project-id>/<pair-id>.jsonl` | One event log per team. See [[event-log]]. |
| `slots/<project-id>.json` | The checkout slots of each repo: path, kind, the team that holds it and its branch. |
| `agents/<project-id>.json` | What the app started outside a team: the agents started from the agent bar with a role (#201), with session, role, title, number, model and effort; each chat, by session, with the model and effort it was started on and the name you gave it (#115); the talks about issues (#123), with session, name, issue, start, model and effort; the explainers of teams (#305, [[explainers]]), one per team, with session, name, team, issue, start, model and effort; on each of them, the key of its name file and the name it gave itself, a chat's since #144 and the others' since #532, kept apart from the name you gave a chat ([[chat-names]]); and when the app saw each of them stop (#150), since Claude Code's listing has no stop time and Done is sorted by it. |
| `chat-names/<key>.json` | The name a session last gave itself (#144, #532), `{ "name": "..." }`, written by the chat-name command. One per session that names itself, by a random key of 32 hex characters: a chat since #144, and since #532 an agent from the agent bar, a talk, an explainer and every agent of a team. The app reads it into `agents/<project-id>.json`, or for a team's agent into its team's record in `pairs/<project-id>.json` ([[team-records]]). It is deleted on **Remove**, and for a team's agents when the team ends ([[chat-names]]). |
| `usage/<session-id>.json` | What a session's status line last saw: the time, the five-hour and seven-day windows, and the model and effort it runs. Deleted after eight days. |
| `briefs/<project-id>/<pair-id>-<agent-id>.md` | A team agent's filled-in brief, passed with `--append-system-prompt-file` ([[agent-start]]). An agent started from the agent bar, a chat (#144), a talk and an explainer (#532) have `briefs/<project-id>/<session-name>.md`. Nothing in the app walks or deletes this folder: `paths.ts` only builds its paths. |
| `briefs/.../<brief>.skills/` | The repo skills plugin of a project role's session whose repo is not the base folder (#538), next to its brief, without the `.md`: `.claude-plugin/plugin.json` and `skills`, a link to the repo's `.claude/skills/` (a junction on Windows). Written again at each start, and kept, as the brief is. See [[skills]]. |
| `teams/<project-id>/<pair-id>/` | The team's own folder (#208), made when the team starts, a team that clarifies its issue too. It stays when the team ends, as its event log does. |
| `teams/.../messages/<number>-<from>-to-<to>.md` | A message file (#209): an answer, or a question for a librarian (#220). See "Message files" below. |
| `teams/.../status.json` | Where the team's issue stands (#210), for the status command. See [[status-command]]. |
| `teams/.../output/<agent-id>.txt` | An agent's recent terminal output from `claude logs`, escape codes taken out, for the team's explainer (#305). Written whole for every agent with a session on each click on **Explain**, and never read by the app. See [[explainers]]. |
| `roles/` | Your own role files, with the example the app puts there ([[role-files]]). |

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
never changes it, and it stays when the team ends. How an answer is made
and delivered is on [[answers]].

**Written for you only.** Files are created with mode `0600` and folders with
`0700`. Review tokens are never stored: a project setting holds the path to
a token file. An agent's report token is in its team's record
([[team-records]]): it guards against mistakes and is not a secret.

**Written atomically.** Every JSON file is written whole to a temporary file,
then renamed over the old one, so a reader sees the old content or the new:
`writePrivateFile` does it in the app, and the chat-name and status line
commands each do it with their own synchronous copy. The event logs are
appended to, one write per line, and put in the order their lines were made
when they are read ([[event-log]]).

**The data files (#362).** The seven JSON files a store of the app keeps for
itself are its data files: `projects.json`, `layout.json`, `keep-awake.json`,
`appearance.json`, and per project `pairs/`, `slots/` and `agents/`. They
have one reader and one writer, both in `src/main/platform/files.ts`, so the
rule for them is written once.

- **The writer.** Each store holds a writer from `jsonFileWriter(path)` and
  calls it with the whole value. The writer turns the value into JSON when
  the write is asked for, pretty with two spaces and a closing line break,
  and writes it with `writePrivateFile`. The writes of one file go one after
  another, so the last write asked for is what stays, and a failed write
  does not stop the next: its caller gets the error. `SlotManager` and
  `RoleAgentStore` keep their own queue and call the writer from inside it,
  so each writes what it holds when its turn comes. The writer's queue
  changes no order there.
- **The reader.** A store reads its file with
  `readJsonOrSetAside(path, schema, report)` and the file's zod schema. A
  missing file is null, and the store keeps its default. A file that is not
  JSON, or does not fit the schema, is moved aside to `<file>.broken-<time>`
  and reported as "`<file>` could not be read. It was moved to `<aside>`.",
  never silently replaced, and the store keeps its default as well.
  Any other error of the read is thrown.

The other JSON files follow other rules. The status file is written by
`TeamStatusWriter` with `writePrivateFile` and no queue, and the tests swap
its write out ([[status-command]]). `chat-names/` and `usage/` are written by
commands, and the app skips a file there it cannot read rather than set it
aside ([[chat-names]], [[usage-bar]]).

**Older and newer files.** `projects.json` is read through zod schemas,
`registrySchema`, `projectSchema` and `settingsSchema` in
`src/main/projects/store.ts`. A key the file does not have gets the schema's
default, so a file an older build wrote reads as it did then, plus the
defaults of what it lacks, such as `gates` (#197), `wikiFolder` (#214),
`autoQueue` and `autoQueueLeaveAlone` (#430), and `rolePacks` (#577)
([[project-settings]]). Since #600 an entry of `rolePacks` is `{ path }`,
and `isRolePack` drops an entry of #577's shape, `{ project, role }`,
rather than failing the schema, which would set the whole file aside
([[role-packs]]). A key the schema does not know is dropped on reading
(a zod object strips it) and is gone from the file at the next write, so an
older build forgets what a newer one added. Only `agentChoices` keeps keys it
does not know. A `version` other than `1` fails the schema, and the file is
set aside as broken, so `version` stays `1` while builds still read each
other's files.

So a change that must run once against an older file is a flag with a
default, not a new `version`. There are two, both in `projects.json` and
both run by `ProjectStore.load` ([[settings-roles]], [[project-settings]]). Missing, each reads
as `false`; with no file, the store starts with each `true`, as there is no
older project.

- `roleSwitchesSaved` (#326): the first load writes the role switches of
  every project in the file and sets it to `true`.
- `needsJacobReplaced` (#552): the first load replaces `needs:jacob` with
  `needs:human` in every project's leave-alone and hidden labels and sets it
  to `true`. Unlike the first, the file is written only when a label was
  replaced. Otherwise the flag waits in memory for the next write, so a load
  with nothing to do writes nothing.

A downgrade drops both flags, so going back and forth runs each once more.
The first only writes the old default for a role with nothing saved, so it
is harmless. The second renames a `needs:jacob` saved in between, which no
issue carries any more.

## Decisions

- 2026-12-18 (#402): "is this path there" is one function, `fileExists` in
  `src/main/platform/files.ts`, where the agents, the checkout slots and the
  pair service each had a private copy. It is true for a file and for a
  folder, and any failure to see the path counts as no. The `fileExists`
  options of `AgentServiceOptions` and `PairServiceOptions` stay so tests can fake
  the file system; the shared function is their default. Ruled out: folding
  in the other uses of `access`, which are not copies: the brief check in
  `src/main/sessions/agents.ts` wants the error thrown, `roles/skills.ts`
  uses it inside a try, and `platform/tools.ts` checks `X_OK`, that a file
  can be run, off Windows ([[finding-programs]]).
- 2026-12-17 (#362): the data files have one reader and one writer in
  `src/main/platform/files.ts`, where they had six adapters, a second copy
  of the reader in `ProjectStore.load` and five write queues, so "a file
  that does not fit its schema is set aside, never replaced", the format and
  "the last write asked for stays" are one rule, read once. Neither takes a
  flag. `readJsonOrSetAside` takes the schema itself as `ZodType<T>`, whose
  input is `unknown` in zod 4, so schemas with `.default()` or `.catch()`,
  such as `registrySchema`, fit with no cast. The writer turns the value
  into JSON when the write is asked for; `ProjectStore` used to at the
  write's turn, and the file that stays is the same, since every change to
  the registry asks for a write right after it. Ruled out: a `parse`
  function, which every caller filled with the same `safeParse` adapter;
  reading a file that is not JSON as `undefined`, as `ProjectStore`'s copy
  did, since a schema that accepts `undefined` would read a broken file as
  empty; and folding in `TeamStatusWriter` and the readers of `usage/` and
  `chat-names/`, which are not copies but follow other rules.
- 2026-12-18 (#399): `appPaths` names only the folders and files something
  uses. It names the roles folder as `rolesDir`, where `src/main/index.ts`
  had joined `roles` by hand three times, and no longer names `logs/`, which
  nothing wrote, nor a project's events folder (`eventsDir`), which nothing
  read: `eventLog` builds the path of a team's log. Ruled out: keeping the
  two names for later, since a name nothing uses has no test of being
  right, and anyone who needs a folder adds it with its first user.
- 2026-12-16 (#326): the one-time save of the role switches is a flag in
  `projects.json`, `roleSwitchesSaved`, read as `false` when it is missing.
  Ruled out: `version: 2`, since `registrySchema` takes `version` as the
  literal `1`, so an older build would set the whole file aside as broken.
  The save at load is written without `projects.changed`, as the rest of a
  load is: `ProjectStore`'s `save()` became `write()` and the announcement,
  and `load()` calls `write()` alone. Announcing would have set off the
  reconciler and an issue fetch from inside `load()`.

## Gotchas

- Two agents can send an answer, with the request command: the role that
  leads an issue, the taskmaster, when another agent of its team asked it a
  question (#213, [[questions]]); and a question librarian, once, to the
  taskmaster that asked it (#220, [[asking-a-librarian]]). Your own roles
  cannot have a step, so only a team led by a taskmaster writes message
  files.
- A value that does not fit is not always a broken file: the agent bar's
  choices ([[agent-bar]]) and the wiki folder ([[project-settings]]) read a
  bad value as Default, and `layout.json` keeps its widths and the strip's
  height within the limits.

## Known debt

- 2026-12-27 (#555): `ProjectStore` in `src/main/projects/store.ts` has two
  one-time steps on load, `saveRoleSwitchesOnce` and `replaceNeedsJacobOnce`.
  Each checks a flag of the registry, sets it and writes. Two copies are
  fine; a third is the time to share the "once on load" step.
- 2026-12-18 (#474): the header comment of `src/main/platform/files.ts`
  ("Writing the app's own data files") no longer covers the file, since it
  holds `fileExists`, a read-only check.
- 2026-12-17 (#424): `TeamStatusWriter` in `src/main/pairs/team-status.ts`
  writes the writer's format, `${JSON.stringify(x, null, 2)}\n`, by hand.
  Two copies, and it follows other rules, so it stays.
- 2026-12-17 (#424): `src/cli/chat-name.ts` and `src/cli/statusline.ts`
  each write a temporary file and rename it over the old one, as
  `writePrivateFile` does, but synchronously and with their own handling of
  errors: the chat-name command writes to stderr, the status line stays
  silent. They predate #362.
- 2026-12-15 (#289): one line of the opening comment of
  `src/main/pairs/messages.ts` runs to 82 characters, past the 80 it wraps
  at.
