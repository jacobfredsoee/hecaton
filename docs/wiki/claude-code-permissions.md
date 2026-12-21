---
title: Claude Code permissions
summary: What was checked by hand about permission prompts: the report command in `auto` mode, `--allowed-tools` in `manual` mode, hand-offs typed by the app, chats naming themselves, a request on standard input, and Read rules.
updated: 2026-12-21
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
  `Bash(<program> *)`, written once in `allowRule` ([[agent-commands]]);
  `folderReadRule` is `Read(//<folder>/**)`.
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.allowedTools`, the rules a team's agent starts
  with: the report command and its messages folder always, the request command
  at the lead step and for a question librarian (#220), the status command
  when its brief has it.
- `src/main/sessions/agents.ts`: `writeChatBrief` gives a chat the chat-name
  rule. `typeWhenIdle` types a hand-off, only into an idle session, with the
  times in `TYPING`.
- `src/main/sessions/claude.ts`: `startArgs` puts `--allowed-tools` last,
  after the prompt. It passes no permission mode.

## How it works

Each fact ends with the Claude Code version it was checked on, the date, and
its issue. The checks ran on macOS with throwaway `hecaton-probe-*`
background sessions, stopped and removed afterwards.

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

So a team's agent starts with the report command's rule and the Read rule for
its messages folder, a chat with the chat-name rule, an explainer with the
Read rule for its team's folder (#305, [[explainers]]), and the prompt always
comes before `--allowed-tools` ([[sessions]]).

Not checked yet: whether a Read rule for a folder also lets a session list
the folder with no prompt, not only read a file it is given by name. An
explainer has to find the output files in its team's folder itself (#305).

## Decisions

These checks rest on decision 17, the permission mode and the commands with no
prompt, and decision 19, hand-offs as a fixed line typed by the app. See
[[decisions]].

## Gotchas

- Never type into a session that is `waiting`: a carriage return would answer
  its prompt. `typeWhenIdle` looks at the session list again right before it
  types.
- A flag that takes a list, such as `--allowed-tools`, swallows whatever comes
  after it, the prompt too. Keep it last.
- In a rule, an absolute path starts with `//`. `folderReadRule` takes an
  absolute folder and adds the second slash.

## Known debt

Nothing yet.
