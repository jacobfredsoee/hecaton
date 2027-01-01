---
title: Sessions
summary: How the app starts a Claude Code session, which sessions it shows and how it lists them, the terminal, an untrusted folder, the allow rules, settings and skills a session starts with, and the environment it starts in.
updated: 2027-01-01
---

## What it does

A session is one Claude Code background session that the app starts and
owns ([[glossary]]): each agent of a team, each agent started from the
agent bar, each chat, each talk and each explainer. The app starts it with
`claude --bg`, follows it with `claude agents --json --all`, shows it with
`claude attach`, stops and removes it with `claude stop` and `claude rm`,
and reads a team agent's recent output with `claude logs` for an explainer
([[explainers]]). What Claude Code was seen to do with each is on
[[claude-code-sessions]].

This page holds what every session shares. Chats, talks and explainers are
on [[chats-and-talks]], what the app types into a session on
[[typing-into-sessions]], and the model and effort on [[models-and-effort]].
How a team's agent gets its brief and session is on [[agent-start]], and
which start does what on [[team-agent-starts]].

## Where the code is

- `src/main/sessions/claude.ts`: `ClaudeBackgroundRunner`, the one
  `SessionRunner`: `start`, `list`, `stop`, `remove`, `logs`,
  `attachCommand`, and `conversationToResume`, the conversation a restart on
  another model continues, read from Claude Code's transcripts and job
  states in `ClaudeRunnerOptions.claudeDir` ([[restart-on-model]]); and
  `startArgs`, the command line of a start, and `transcriptFile`.
- `src/main/sessions/runner.ts`: `StartOptions`, `SESSION_PREFIX`,
  `SessionStartError`, `WorkspaceNotTrustedError`, `isSessionMarker` and
  `sessionEnv`. `src/main/sessions/parse.ts`: `parseStartOutput`,
  `parseNotTrusted`, `parseAgentsJson` and `parseCopiedFrom`.
- `src/main/sessions/agents.ts`, on `AgentService`: `newChat`,
  `newRoleAgent` and `talk`; `startInBaseFolder` and `terminalExited`, for
  an untrusted folder; `sync` and `attach`, the terminals.
- `src/main/sessions/trust.ts`: what waits for a folder to be trusted, as
  data: `TrustWaiting`, `OpenTrust` and `ChatStart`, and the pure
  `trustView` and `stillNotTrusted`.
- `src/main/sessions/poller.ts`: `SessionPoller` and
  `FAILED_LISTINGS_REPORTED`.
- `src/main/sessions/terminals.ts`: `TerminalManager`, over
  `src/main/platform/pty.ts`. `src/renderer/src/terminals/TerminalView.tsx`
  draws a terminal with xterm.js.
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.allowedTools`, a team agent's allow rules.
  `src/main/events/command.ts`: the rules themselves ([[building-agent-commands]]).
- `src/main/roles/skills.ts`: `roleStartOptions`, and
  `writeRepoSkillsPlugin`, a project role's repo skills plugin
  ([[skills]]). `src/main/index.ts`: `skillsDir`.
- `src/shared/agents.ts`: `trustStartLabel`.
- Tests: `claude.test.ts`, `parse.test.ts`, `poller.test.ts`,
  `agents.test.ts`, `trust.test.ts` and `terminals.test.ts` in
  `src/main/sessions/`;
  `skills.test.ts` and `command.test.ts`; end to end, `e2e/agents.spec.ts`,
  `e2e/agent-bar.spec.ts` and `e2e/skills.spec.ts`.

## How it works

**The start.** Every session starts in the project's base folder (decision
2, see [[decisions]]), with one command line that `startArgs` builds as an
argument array, never through a shell:

```
claude --bg --name <name> --append-system-prompt-file <brief> --plugin-dir <skills> --plugin-dir <repo skills> --model <model> --effort <level> --resume <sessionId> --settings <status line, edit guard> "<first prompt>" --allowed-tools <rules>
```

After the name, each part is there only when it is given: the brief for
every session but a talk; the skills folder for a session with a role, and
the repo skills plugin for a project role whose repo is not the base folder
(below); the model and effort when chosen ([[models-and-effort]]), and
`--resume` on another model when there is a conversation to resume
([[restart-on-model]]); the settings, below; the first prompt, which a
chat has none of;
and the allow rules, last, since `--allowed-tools` takes a list and would
swallow a prompt after it ([[claude-code-permissions]]). `startArgs`
refuses a name that does not start with `hecaton-`, a first prompt that
starts with a dash, a model or effort the app does not take, a resume value
that is not a session id, and a skills folder or repo skills plugin that is
not absolute.

**Names.** Each kind of session has a name of its own, which starts with
`hecaton-` and says whose session it is: see [[session-names]].

**The listing.** `list` runs `claude agents --json --all`, every 3 seconds
(`SessionPoller`), with 15 seconds to answer, and keeps only the sessions
whose name starts with `hecaton-`. `--all` keeps stopped sessions in the
list, with no `status`, so a stopped session, which `claude attach`
resumes, is told apart from one that is gone ([[claude-code-sessions]],
[[agent-session-state]]). A session Claude Code could not start has no
`status` either, but `state: "failed"`. For such a session alone, `list`
reads its reason from its job state into `SessionInfo.failure` (#574,
[[claude-code-failed-sessions]]).

**A failed listing (#110)** keeps the last list and shows nothing at first.
When three listings in a row have failed (`FAILED_LISTINGS_REPORTED`), the
selected project's agents pane says "Could not list sessions: <reason>",
and updates it on each further failure, so a real problem, such as Claude
Code missing or its service down, still shows. The message goes as soon as
a listing works. Other messages in the pane, such as a chat that could not
start, are not cleared by a listing; starting a chat, a talk or an agent
from the bar clears any.

**The terminal.** Each running session of the selected project, of every
kind, has a pseudo-terminal running `claude attach <id>` in the base folder,
drawn with xterm.js. A stopped session has none. A terminal is closed when
its session stops or goes, or its project is no longer selected, except for
30 seconds after a Restart (`RESUME_GRACE_MS`, [[chats-and-talks]]). What
the terminal does is on [[claude-code-terminal]], and how it keeps its
output across a reload on [[restart-and-reload]].

**An untrusted folder.** When `claude --bg` refuses a folder Claude Code does
not trust (`parseNotTrusted`), the app opens an interactive `claude` in a
terminal in the folder Claude Code names, so you can accept the trust prompt.
The agents pane then has a button after what is started (`trustStartLabel`):
**Start chat**, **Start talk**, **Start explainer**, or the role's title, such
as **Start Worker**. That button, or the end of the trust terminal, tries the
start once more, and the terminal closes once the session runs. If the folder is
still not trusted, the pane says so:

- Pressed while the trust terminal is still open: "Claude Code does not
  trust <folder> yet. Choose Yes in the terminal, then press Start chat.",
  with the button's own name.
- Once the trust terminal has ended: "Claude Code still does not trust
  <folder>. Choose Generalist in the agent bar, to be asked again.", with
  the role's title, "Talk about it on the issue" for a talk, or "Explain on
  the team" for an explainer.

This holds for a chat, a talk, an explainer and an agent from the bar with a
role.

What waits is data the start passes to `startInBaseFolder` (#384): a
`TrustWaiting` with its name in a failure message (`what`), the fields the trust
box shows (`view`), where to start it again (`askAgain`) and its own `retry()`.
`newChat`, `newRoleAgent`, `talk` and `explain` each build one. `AgentService`
keeps one `OpenTrust`, the trust terminal with its `waiting`, while the prompt
is open, and `terminalExited` calls `waiting.retry()`. No code branches on the
kind of start, so a new start that can meet the prompt adds no branch here.

**Settings.** `--settings` takes one JSON, given on the command line only,
so your own settings files are not touched. It holds the status line command
([[claude-code-status-line]]), which every session gets, and for a team's
agent, while its project keeps agents in their checkout, the edit guard
(`editGuard`, #300): a `PreToolUse` hook on `Edit|Write|NotebookEdit` that
refuses an edit outside the team's checkout ([[edit-guard]]). With neither,
there is no `--settings`.

**Allow rules.** A session runs these with no permission prompt (decision
17), at every start: the first, after its session was removed, and on
another model. Each command's rule is `Bash(<program> *)`
([[building-agent-commands]]).

| Session | Allow rules |
| --- | --- |
| Every agent of a team | The report command, `Read(//<its team's messages folder>/**)` (#209, `folderReadRule`), and the chat-name command (#532) |
| A team's agent at the lead step (#208), and a question librarian (#220) | The request command too |
| A team's agent whose role's brief uses `{{status}}` (#210) | The status command too |
| A chat (#144), an agent from the bar, a talk (#532) | The chat-name command |
| An explainer (#305) | `Read(//<its team's folder>/**)`, which covers the team's status file, the agents' output files and the messages ([[explainers]]), and the chat-name command (#532) |

The Read rule is there because the messages folder is in the app's data
folder, outside the base folder, where reading stops on a prompt in
`manual` mode ([[claude-code-permissions]]). With it, an agent reads an
answer's message file ([[typing-into-sessions]]) with no prompt. The folder
in a Read rule is written in POSIX form: as it is on macOS, and on Windows
with the drive as its first folder, `/c/Users/...` ([[full-paths]]).

**The skills that ship with the app (#202, decision 40).** A session with a
role, a team's agent or an agent from the bar with a role, starts with
`--plugin-dir` set to the app's skills folder, `resources/skills/`, so it has
the app's skills for that session only ([[claude-code-plugins]]). Every
start of one does: the first, a team's agent started again after its
session was removed, and a change of model or effort, since a copy started
with `--resume` keeps no plugin. A Restart that attaches to a stopped
session keeps the one it had. A chat, a talk and an explainer have no role
and get none, so a chat stays a session with no special skills (#113). The
folder is an absolute path, one item of the argument array, and comes before
the
prompt: `--plugin-dir` takes one value, so it cannot swallow it. Packaged,
it is unpacked next to the app's archive (`skillsDir`); a run from the
source folder points at that checkout's `resources/skills/`.
`roleStartOptions` turns a role's brief file, the skills folder, the repo
skills plugin, its model and its effort into start options, and every start
of a session with a role goes through it, so none leaves the skills out.

**A project role's own skills (#538).** A project role from a repo that is
not the base folder also gets the skills in that repo's `.claude/skills/`,
through the repo skills plugin, a second `--plugin-dir` after the app's
([[skills]]). Each start that passes a brief writes it again next to the
brief: a start from the bar, a team's agent, and a restart of either on
another model. A Restart that attaches keeps it, as it keeps the app's.

**The environment.** Every `claude` the app runs, the start, the listing,
`claude stop`, `claude rm`, `claude attach` and the `claude` that asks you
to trust a folder, runs without the session markers ([[glossary]]):
`CLAUDECODE`, `CLAUDE_PID`, `AI_AGENT`, `CLAUDE_JOB_DIR` and every
`CLAUDE_CODE_*`, such as `CLAUDE_CODE_CHILD_SESSION` and the messaging
socket and token (`sessionEnv`). Only the ones in the app's own
environment are removed, which it inherits when it is launched from inside
a session. A setting your shell profile adds, such as
`CLAUDE_CODE_USE_BEDROCK`, still reaches the sessions of an app started from
the Dock. `CLAUDE_EFFORT` is left alone: every session sets its own (#99,
[[claude-code-models-and-effort]]).

Apart from the markers, it is the command environment
([[finding-programs]]): your login shell's on macOS, and on Windows, which has
none, the app's own, with one `PATH` and the folders of Claude Code's native
installer, GitHub CLI and Git for Windows in front. `claude` is looked up on
that `PATH`. On Windows that is `claude.exe`: an npm `claude.cmd` cannot start
without a shell, so the environment check says how to install Claude Code
with the native installer instead.

## Decisions

- 2026-12-12 (#84): the markers are matched by name (`isSessionMarker`),
  since Claude Code adds new ones ([[claude-code-sessions]]). Ruled out: a
  fixed list, which missed `CLAUDE_CODE_HOST_SHORT_TEMP_DIRS`.
- 2026-12-12 (#110): a failed listing shows only after three in a row. One
  slow listing is not worth a message: a listing that runs while the Mac
  sleeps is past its 15 seconds when it wakes. Ruled out: a message on the
  first failure.

- 2026-12-17 (#384): what waits for the trust prompt is a `TrustWaiting`
  that the start hands over, with its texts and its retry, and the state is
  one `OpenTrust`, in `trust.ts`. `startInBaseFolder` and `terminalExited`
  stay on `AgentService`, since they open terminals and emit views. Ruled
  out: a union of kinds with a branch for each in `agents.ts`, which needed
  four edits for a new start; moving those methods too, which would only
  move code.

## Gotchas

- An error in what the app does with a listing, not in the listing itself,
  shows "Could not list sessions" at once, not after three.

## Known debt

- 2027-01-01 (#604): in `src/main/sessions/poller.ts`, the first line of
  `SessionPollerOptions.onError`'s comment, "Listing has failed three times
  in a row, or more: called", is short and not wrapped like the lines under
  it, and it says "three" where it could name `FAILED_LISTINGS_REPORTED`, so
  that it follows the constant if that changes.
- 2026-12-29 (#575): in `src/main/sessions/claude.ts`, `startArgs` still
  checks its folders with `isAbsolute` from `node:path`, while
  `conversationToResume` checks the session's `cwd` with `isFullPath`, the
  project's way since #565 ([[full-paths]]). They were left as they were.
- 2026-12-16 (#341): in the opening comment of `src/main/roles/skills.ts`,
  which #268 repointed to this wiki, the line that names
  `docs/wiki/claude-code-plugins.md` runs past 80 columns.
- 2026-12-17 (#415): only its tests pass `SessionPoller` its `intervalMs`
  option, in `src/main/sessions/poller.ts`. `AgentService` no longer has an
  option to pass one through (#357), so the app always lists every 3
  seconds, the default.
- 2026-12-17 (#384): in `src/main/sessions/trust.ts`, `TrustWaiting.view`
  repeats the `talk` and `role` fields of `AgentsView['trust']`; a `Pick`
  of them would keep the two in step. In `trust.test.ts`, the test name
  "says where to start the start again" reads awkwardly.
