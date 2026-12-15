---
title: Data on disk
summary: The app's data folder, the two of them, every file in it, and how each is written and read.
updated: 2026-12-15
---

## What it does

Everything the app keeps lives in its data folder, under Electron's user data
folder: `~/Library/Application Support/Hecaton/` on macOS. Nothing is written
into a project except the worktrees in `.claude/worktrees/` and one line in
the repo's local git exclude file that hides them (design section 10).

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

## How it works

**The files**, by path inside the data folder:

| Path | What it holds |
| --- | --- |
| `projects.json` | The registry: the selected project, and per project its base folder, the repos found and those that could not be used, its settings ([[project-settings]]), the issue list's label filter and the agent bar's choices. The order of `projects` is the tab order (#183): a new project goes at the end, and removing one leaves the others in their order. |
| `layout.json` | The window's layout (#75, #126): the widths of the agents pane and the issue list, and whether the project box on top of the issue list is open. One for the whole app. No file, or no boolean for the box, is collapsed. |
| `keep-awake.json` | Whether the keep-awake toggle is on, `{ "version": 1, "on": true }`. One for the whole app. No file is off. See [[keep-awake]]. |
| `appearance.json` | The appearance from View > Appearance (#157) or the appearance switch (#163), `{ "version": 1, "appearance": "light" }`: `system`, `light` or `dark`. One for the whole app. No file is `system`, which follows the Mac. |
| `pairs/<project-id>.json` | The project's team records. See "A team's record" below. |
| `events/<project-id>/<pair-id>.jsonl` | One event log per team. |
| `slots/<project-id>.json` | The checkout slots of each repo: path, kind, the team that holds it and its branch. |
| `agents/<project-id>.json` | What the app started outside a team: the agents started from the agent bar with a role (#201), with session, role, title, number, model and effort; each chat, by session, with the model and effort it was started on, the name you gave it (#115), and since #144 the key of its name file and the name it gave itself, kept apart from yours; the talks about issues (#123), with session, name, issue, start, model and effort; and when the app saw each of them stop (#150), since Claude Code's listing has no stop time and Done is sorted by it. |
| `chat-names/<key>.json` | The name a chat last gave itself (#144), `{ "name": "..." }`, written by the chat-name command. One per chat started since #144, by a random key of 32 hex characters. The app reads it into `agents/<project-id>.json` and deletes it when the chat is removed. |
| `usage/<session-id>.json` | What a session's status line last saw: the time, the five-hour and seven-day windows, and the model and effort it runs. Deleted after eight days. |
| `briefs/<project-id>/<pair-id>-<agent-id>.md` | A team agent's filled-in brief, passed with `--append-system-prompt-file` ([[agent-start]]). An agent started from the agent bar, and a chat (#144), has `briefs/<project-id>/<session-name>.md`. |
| `teams/<project-id>/<pair-id>/` | The team's own folder (#208), made when the team starts, a team that clarifies its issue too. It stays when the team ends, as its event log does. |
| `teams/.../messages/<number>-<from>-to-<to>.md` | A message file (#209). See "Message files" below. |
| `teams/.../status.json` | Where the team's issue stands (#210), for the status command. See [[status-command]]. |
| `roles/` | Your own role files, with the example the app puts there ([[roles]]). |
| `logs/` | Named in `appPaths`, but nothing writes it: the app logs to the console. |

**A team's record.** It holds the issue, the repo, the assignment, the slot,
the branch, the list of agents (role, model, effort, session, token), the
auto-merge switch, the status and what needs you.

- A queued team is a record too (#100): status `queued`, the time it was
  queued and whether with "Start anyway", with no slot, branch or agents
  until it starts. So the queue survives a restart in the same order.
- A team waiting for its blockers (#117) is a queued record with the open
  blockers it waits for, `waitsFor`, so it is still waiting after a restart.
- A team that clarifies its issue (#206) has one role at the before step with
  checkout `none`: no slot, no branch, auto-merge off, and its one agent
  `planner-1`.
- A new team on an issue replaces the issue's failed or stopped records. A
  done or merged one stays, so Done keeps it.

**Message files.** An answer from one agent of a team to another's question,
such as `001-taskmaster-1-to-worker-1.md`. They are numbered per team from
`001`, after the answers the log says were saved. A file holds who it is from
and to, with their roles, the time of the request that sent it and the
question it answers, each on a line of its own, then a `---` line and the
text as the agent gave it. The app writes it once and never changes it, and
it stays when the team ends. How an answer is made and delivered is in
[`docs/design.md`](../design.md#11-pair-lifecycle), section 11, until #270
moves it.

**Written for you only.** Files are created with mode `0600` and folders with
`0700`. Review tokens are never stored: a project setting holds the path to
a token file. An agent's report token is in its team's record: it guards
against mistakes and is not a secret.

**Written atomically.** Every JSON file is written whole to a temporary file,
then renamed over the old one, so a reader sees the old content or the new.
The event logs are appended to, one write per line.

**Read with care.** A JSON file that cannot be read when the app starts is
moved aside to `<file>.broken-<time>` and reported, never silently replaced.
The app then starts with an empty one. A missing file is the default.

## Decisions

Nothing yet.

## Gotchas

- Only the role that leads an issue can send an answer, with the request
  command. No built-in role leads yet, and your own roles cannot have a
  step, so no team writes message files until the taskmaster comes (#211).
- `projects.json` is set aside by its own code in `ProjectStore.load`, not by
  `readJsonOrSetAside`. The rule is the same.
- A value that does not fit is not always a broken file: the agent bar's
  choices and the wiki folder read a bad value as Default
  ([[project-settings]]), and `layout.json` keeps its widths within the
  limits.

## Known debt

Nothing yet.
