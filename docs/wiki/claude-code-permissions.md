---
title: Claude Code permissions
summary: What was checked by hand about permission prompts: the report command in `auto` mode, `--allowed-tools` in `manual` mode, hand-offs typed by the app, chats naming themselves, a request on standard input, Read rules, a PreToolUse hook that refuses an edit, as the edit guard does, and that the rules match Windows paths.
updated: 2027-01-01
---

## What it does

The app's sessions run in your own permission mode, `auto` by default, and
only the app's own commands, and the reading of a team's message files, are
allowed with no prompt (decision 17, see [[decisions]]). The app types into a
session only when it is idle, never on a prompt. This page holds what was
checked by hand against the real Claude Code about what stops a session on a
permission prompt and what lets it run with none. Which session gets which
rule is on [[sessions]].

The sessions themselves are on [[claude-code-sessions]]. The other hand checks
are listed there.

## Where the code is

- `src/main/events/command.ts`: the allow rules. `reportAllowRule`,
  `requestAllowRule`, `teamStatusAllowRule` and `chatNameAllowRule` are each
  `Bash(<program> *)`, written once in `allowRule` ([[building-agent-commands]]);
  `folderReadRule` is `Read(//<folder>/**)`, with the folder in the POSIX
  form `posixPath` writes ([[full-paths]]).
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.allowedTools`, the rules a team's agent starts
  with: the report command and its messages folder always, the request command
  at the lead step and for a question librarian (#220), the status command
  when its brief has it, and the chat-name command when it has a naming key
  (#532).
- `src/main/sessions/agents.ts`: the private `naming` gives a chat, an agent
  from the bar, a talk and an explainer the chat-name rule (#144, #532).
  `typeWhenIdle` types a hand-off, only into an idle session, with the
  times in `TYPING`.
- `src/main/sessions/claude.ts`: `startArgs` puts `--allowed-tools` last,
  after the prompt. It passes no permission mode. A team's agent's
  `--settings` can hold the edit guard's `PreToolUse` hook
  ([[edit-guard]]).

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The checks ran on macOS, except those under "On Windows", with
throwaway `hecaton-probe-*` background sessions, stopped and removed
afterwards.

**The report command and `--allowed-tools`**

- In the default `auto` permission mode a session runs the report command
  without a permission prompt. In `manual` mode it stops on one (`waiting`,
  `waitingFor: "permission prompt"`) unless the session is started with
  `--allowed-tools "Bash(node <report script> *)"`, which lets it run with no
  prompt. (2.1.332, 2026-12-11, #15)
- `--allowed-tools` takes a list of values, so it must come after the prompt:
  placed before it, it takes the prompt as one more tool rule and the session
  starts idle. (2.1.332, 2026-12-11, #15) `claude --help` lists it as
  `--allowed-tools <tools...>`, and `--plugin-dir <path>` with one value, so
  `--plugin-dir` can come before the prompt. (2.1.345, 2026-12-15, #264)
  `--add-dir <directories...>` takes a list too, so it would swallow a
  prompt after it as well. (2.1.352, 2026-12-23, #538)
- In `manual` mode a read-only command such as `echo` runs with no prompt.
  (2.1.332, 2026-12-11, #18)

**Hand-offs typed by the app**, through its own delivery code,
`typeWhenIdle`, run against `hecaton-probe-handoff` and
`hecaton-probe-permission2`:

- Into an idle session with no attach terminal open, the app opened one, typed
  the line, a carriage return 250 ms later, and closed the terminal 1.5 s after
  that. The session received the line as a prompt and answered it, and kept
  running after the terminal closed. (2.1.332, 2026-12-11, #18)
- A session in `manual` mode that was asked to run `node -e ...` stopped on a
  permission prompt (`waiting`, `waitingFor: "permission prompt"`). The
  delivery code refused (`not-idle`), opened no terminal, and typed nothing:
  the session was still waiting on the same prompt afterwards. (2.1.332,
  2026-12-11, #18)

**Chats name themselves**, with `hecaton-probe-144-*` sessions started as the
app starts a chat: no prompt, `--append-system-prompt-file` with the chat's
brief, `--allowed-tools "Bash(node <chat-name script> *)"` last, and the
session markers removed. Each first request was typed through `claude attach`
in a pseudo-terminal, as the app types.

- Asked "What is the difference between a mutex and a semaphore? Answer in two
  sentences.", a chat in your default mode (`auto`) ran
  `node <chat-name script> --file <its name file> "Mutex vs semaphore"` before
  it answered, with no permission prompt, and the name file held
  `{"name":"Mutex vs semaphore"}`. Its answer did not mention the name.
  (2.1.332, 2026-12-12, #144)
- A second chat started with `--permission-mode manual` did the same with no
  prompt: the allow rule covers the command. (2.1.332, 2026-12-12, #144)
- A third in `manual` mode without `--allowed-tools` stopped on a permission
  prompt (`waiting`, `waitingFor: "permission prompt"`), titled "Set this
  chat's name in the app", and wrote nothing. So the rule is what lets it run.
  (2.1.332, 2026-12-12, #144)
- A follow-up on the same subject ("Which of the two would you use to limit a
  pool of 5 database connections?") left the name as it was. A clearly
  different one ("Different topic: how do I keep scrambled eggs soft?")
  renamed the `manual` chat to "Soft scrambled eggs", again with no prompt.
  (2.1.332, 2026-12-12, #144)

**A request on standard input, and Read rules**, with `hecaton-probe-209-*`
sessions started with `--permission-mode manual` in a trusted folder that is
not a git repository, the session markers removed, against a scratch data
folder with spaces in its path (`~/Library/Application Support/Hecaton Probe
209/`, never the app's own), removed afterwards:

- A probe started with `--allowed-tools` set to the report command's rule and
  `Bash(node <request script> *)`, asked to run
  `<request command> answer --to worker-1 <<'EOF'`, two lines with backticks,
  double and single quotes and `$HOME`, then `EOF`, ran it with no permission
  prompt. The log's line held the text exactly as written, with its last line
  break. So the allow rule covers a command with a heredoc, and a `--text`
  flag is not needed. (2.1.345, 2026-12-15, #209)
- Reading a file outside the session's folders stops on a prompt. A probe with
  the report command's rule alone, asked to read a message file in the scratch
  data folder with the Read tool, stopped on a permission prompt (`waiting`,
  `waitingFor: "permission prompt"`), "Do you want to proceed?", which offered
  to allow reading from that folder for the session. (2.1.345, 2026-12-15,
  #209)
- A Read rule for the folder lets it read with no prompt. Started with
  `Read(//<messages folder>/**)` next to the report command's rule, a probe
  read the file and answered with the marker word in it, with no prompt. `//`
  starts an absolute path in a rule, and the spaces in the path need nothing.
  (2.1.345, 2026-12-15, #209)

**A hook that refuses an edit**, with `hecaton-probe-300-*` background
sessions started as the app starts a team's agent with the edit guard: in a
trusted scratch base folder made for the check, with a `checkout` and a
`copy` folder in it, the session markers removed, and `--settings` holding
only the `PreToolUse` hook on `Edit|Write|NotebookEdit` with the built
`guard.cjs` and `--checkout <base>/checkout`. The prompt asked, in order,
for a Write in `copy`, a Read and an Edit in `copy`, then a Write and an
Edit in `checkout`. The check had to edit files, so the scratch folder was
deleted afterwards, with the sessions.

- In `auto` mode the Write and the Edit in `copy` were refused. The agent
  got the reason as the tool's error, after Claude Code's prefix:
  `PreToolUse:Write hook error: Hecaton keeps this team's agents in their
  checkout. ...`. There was no permission prompt: the session went on to the
  next step and ended idle. The Read in `copy` ran, and the Write and the
  Edit in `checkout` worked. The guard wrote one log line per refusal.
  (2.1.352, 2026-12-21, #300)
- In `manual` mode the same two edits were refused, with no prompt. The
  Write in `checkout` then stopped on Claude Code's own prompt, "Do you want
  to create w-manual.txt?" (`waiting`, `waitingFor: "permission prompt"`), as
  it would with no hook: a hook that gives no answer leaves the edit to the
  permission mode. (2.1.352, 2026-12-21, #300)
- In `manual` mode with `--allowed-tools Write Edit`, the edits in `copy`
  were still refused: the hook's `deny` wins over an allow rule. The edits
  in `checkout` ran with no prompt. (2.1.352, 2026-12-21, #300)
- The stopped `auto` session, resumed with `claude attach` and asked for
  another Write in `copy`, refused it and logged it: a stopped session keeps
  the hooks it started with. (2.1.352, 2026-12-21, #300)

How Claude Code takes a `PreToolUse` hook's answer, from its hooks reference
and not checked by hand beyond the `deny` above: on exit 0 it reads the JSON
on standard output, where `permissionDecision: "deny"` blocks the tool with
`permissionDecisionReason` as the agent's error; exit 2 blocks it, with
standard error as the agent's error; any other exit is a non-blocking error,
and the tool runs. So a hook that cannot start (exit 127) or throws (exit 1)
blocks nothing.

So a team's agent starts with the report command's rule and the Read rule for
its messages folder, a chat with the chat-name rule, an explainer with the
Read rule for its team's folder (#305, [[explainers]]), and the prompt always
comes before `--allowed-tools` ([[sessions]]). A guarded team agent also has
the edit guard's hook, whose refusal never stops it on a prompt
([[edit-guard]]).

**On Windows**, with `hecaton-probe-464-*` sessions on Windows 11 (build
26300), started with `--permission-mode manual` in a trusted folder and with
the session markers removed. The rules and the command line were the ones
`folderReadRule`, `reportAllowRule` and `reportCommandLine` build, for the
installed app's `Hecaton.exe` and `report.cjs`, and a scratch folder with
spaces in its path, removed afterwards:

- A Read rule in POSIX form matches the Windows folder. With
  `Read(//c/Users/<you>/AppData/Local/Hecaton Probe 464/messages/**)`, a probe
  read a file there by its `C:\...` path with no prompt. Without the rule, the
  same read stopped on a permission prompt. (2.1.358, 2027-01-01, #464)
- With that rule the probe also listed the folder with no prompt, with
  `ls 'C:\...\messages'` in the Bash tool. An explainer has to find the output
  files in its team's folder that way (#305). The probe without the rule
  stopped at the read, so it does not show whether `ls` needs the rule.
  (2.1.358, 2027-01-01, #464)
- The allow rule of the report command matches with its backslashes:
  `ELECTRON_RUN_AS_NODE=1 'C:\...\Hecaton.exe' 'C:\...\report.cjs' ...` ran in
  Git Bash, the shell of the Bash tool, with no prompt. Without the rule it
  stopped on a permission prompt. The command itself refused the probe's
  made-up token (exit 2). (2.1.358, 2027-01-01, #464)
- In `auto` mode, a chat that a build from the source folder started named
  itself with the chat-name command, with no prompt. The teams of #572, #582,
  #581 and #586 ran from start to merge on the PC, and Jacob saw no permission
  prompts. (2.1.358 for the chat, 2027-01-01, #464)

## Decisions

These checks rest on decision 17, the permission mode and the commands with no
prompt, and decision 19, hand-offs as a fixed line typed by the app. See
[[decisions]]. Why the edit guard is a hook that refuses, and never allows,
is on [[edit-guard]].

## Gotchas

- Never type into a session that is `waiting`: a carriage return would answer
  its prompt. `typeWhenIdle` looks at the session list again right before it
  types.
- A flag that takes a list, such as `--allowed-tools`, swallows whatever comes
  after it, the prompt too. Keep it last.
- In a rule, an absolute path starts with `//`. `folderReadRule` takes a
  full path of the system, writes it in POSIX form, which on Windows turns
  `C:\Users\you\x` into `/c/Users/you/x`, and adds the second slash:
  `Read(//c/Users/you/x/**)` ([[full-paths]]). On macOS and Linux the folder
  stays as it is.
- A hook blocks only by exit 2 or a JSON `deny`. A hook meant to refuse must
  not fail any other way, or the tool runs.
- A hand check that has to edit files, as #300's did, makes scratch folders
  for it and deletes them afterwards. A Claude Code job's own temp folder,
  `~/.claude/jobs/<id>/tmp`, is inside `~/.claude`, which the edit guard
  allows, so it is no place for the folder the guard should refuse.

## Known debt

Nothing yet.
