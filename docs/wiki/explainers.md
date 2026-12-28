---
title: Explainers
summary: Explain on a running team's heading, the explainer it starts or opens, one per team, the output files the app writes for it on every click, its Read rule and fixed first prompt, and why it only reads.
updated: 2026-12-28
---

## What it does

**Explain**, on the heading of a running team in the agents pane, starts an
explainer (#305): a chat with no role in the project's base folder, like a
talk ([[chats-and-talks]]), that reads one team and tells you where it
stands. It reads the team's status file with its whole timeline
([[status-command]]), the recent terminal output of every agent of the team
that has a session, and the team's issue and pull request. It answers first
in a few lines: where the team stands, what it waits on and why, and what you
could do, with the exact words to send where that helps. Then it waits for
your questions.

It only reads. It types into no session, never stops, restarts or removes
one, changes nothing on GitHub and changes no files. What to do is your call.

It is offered on every running team, not only on a stuck one ([[stuck]]):
the app calls a team stuck only once its pull request is open, and a team
can stall before that.

## Where the code is

- `src/main/sessions/explainers.ts`, pure: `EXPLAIN_WORD`,
  `explainSessionName`, `isExplainSessionName`, `ExplainFiles`,
  `explainPrompt`, `explainLabel`, `ExplainAction` and `explainAction`, and
  `outputFileName`.
- `src/main/sessions/agents.ts`: `ExplainOptions`; on `AgentService`,
  `explain` with its `explainStarts`, and the private `startExplainer`,
  `writeOutput` and `explainerSessions`; the explainer in `view`,
  `ownSessions` and `restartOnModel`; `canExplain` in `pairView`.
- `src/main/sessions/role-agents.ts`: `ExplainerRecord`, and on
  `RoleAgentStore`, `explainers`, `addExplainer`, `forgetExplainer`,
  `replaceExplainer`, and `remove`, which forgets one.
- `src/main/sessions/runner.ts`: `SessionRunner.logs`.
  `src/main/sessions/claude.ts`: `ClaudeBackgroundRunner.logs`, which runs
  `claude logs <id>`. `src/main/sessions/parse.ts`: `logsText`.
- `src/main/platform/paths.ts`: `outputDir`. `src/main/index.ts`: the
  `explain` option of `AgentService`, with the team's folder, status file and
  output folder. `src/main/events/command.ts`: `folderReadRule`.
- `src/shared/agents.ts`: `PairAgentsView.canExplain`, `AgentsView.trust`'s
  `explain` and `trustStartLabel`. `src/shared/ipc.ts` and
  `src/main/ipc/handlers.ts`: `agents.explain`.
- The window: `PairGroup` and `TrustActions` in
  `src/renderer/src/agents/AgentsPane.tsx`, and `startExplainer` in
  `src/renderer/src/agents/useAgentStarter.ts`.
- Tests: `src/main/sessions/explainers.test.ts`; "AgentService: Explain on a
  running team (#305)" in `agents.test.ts`; `role-agents.test.ts`,
  `parse.test.ts` for `logsText` and `claude.test.ts` for `claude logs`
  against the fake; end to end, `e2e/explain.spec.ts`.

## How it works

**The button.** The main process sets `canExplain` on a team's view while
the team is starting or running (`isActive`), never on a merged or done one.
A stopped or failed team is not in the agents pane at all (`pairAgents` in
`src/main/index.ts` lists only starting, running, merged and done teams).
The window draws **Explain** before **Stop** only when `canExplain` is set,
with the tooltip "Start a session that reads this team and explains where it
stands" ([[agents-pane]]). A click sends `agents.explain` with only
`{ projectId, pairId }`, and is disabled while another start from the window
runs. Two clicks at once start one: the window's guard
(`useOneAtATime`, [[window]]), and `explainStarts`, one start or open per
team in the main process.

**Start or open.** `explainAction` decides, from whether the team runs, the
team's explainer record, and the session list, read afresh when there is a
record:

- A team that is not running is refused with `UnknownAgentError`, "Only a
  running team can be explained.", which reaches the window as `not-found`,
  as a team the project does not have does. Only a race gets there, since
  the button is not shown.
- A record whose session is listed, stopped or not, and named as an
  explainer: that one is opened, and nothing starts.
- No record: one starts.
- A record whose session was removed outside the app, or whose session's
  name is not an explainer's: the record is forgotten, and one starts.

**Remove** on an explainer forgets its record, so the next click starts a
new one.

**The output files.** On every click, before it starts or opens the
explainer, the app runs `claude logs <id>` (`SessionRunner.logs`, up to 30
seconds) for each agent of the team that has a session, all at once, takes
the escape codes out with `logsText`, and writes the text whole to
`teams/<project-id>/<pair-id>/output/<agent-id>.txt` ([[data-on-disk]]).
`logsText` drops CSI, OSC, character-set and other two-character escapes,
turns each carriage return into a line break, and drops every other control
character but the tab and the line break. An agent whose output cannot be
read gets a file that says so, "The app could not read the output of
`<agent-id>`: `<reason>`", and the explainer still starts. The folder is
made even when no agent has a session yet, so the folder the prompt names is
always there. A failure to list the sessions or to write a file says "The
explainer could not start: `<reason>`" in the agents pane.

**The start.** In the project's base folder, on your Claude Code default
model and effort (no `--model`, no `--effort`), with no skills and a brief
that is only its naming part (#532, [[chat-name-command]]), named
`hecaton-<project>[-<repo>]-<number>-explain` ([[session-names]]), and with
two allow rules: the chat-name command's, and `Read(//<team folder>/**)`
(`folderReadRule`, with the folder in POSIX form on Windows,
[[full-paths]]). The Read rule covers the status file, the output files and
the messages, which are all in the app's data folder, outside the base
folder ([[sessions]]). The first prompt is fixed app text with only the
issue's key and the two paths filled in, never a title or a description, as
one item of the argument array.
`explainPrompt` refuses anything that is not an issue key, and a path that
is not a full path of the system, one with a drive on Windows
([[full-paths]]), or that holds a control character:

```
Explain where the team on issue <owner>/<repo>#<n> stands, and what holds it up. Read the team's status and its whole timeline in <team folder>/status.json, and the recent terminal output of each of its agents in the files in <team folder>/output. Read issue <owner>/<repo>#<n> on GitHub with its comments, and its pull request if it has one. Then tell me in a few lines where the team stands, what it waits on and why, and what I could do, with the exact words to send where that helps. Then wait for my questions. The app writes the output files again each time I press Explain, so read them again when I ask again. Only read and explain. Do not type into any session, and do not stop, restart or remove one. Do not change anything on GitHub, and do not change any files.
```

It reads the issue and the pull request with `gh` as a talk does, under
your own permission settings: it has no allow rule for `gh`. A folder not
trusted yet is asked about as for a talk: the trust box's button reads
**Start explainer**, and once the trust terminal has ended the pane says to
"Choose Explain on the team, to be asked again" ([[sessions]]).

**Its record** is kept as `explainers` in `agents/<project-id>.json`, one per
team: session, name, team, issue key, start, model and effort, and the key
of its name file and the name it gave itself ([[data-on-disk]]).
`addExplainer` replaces any record the team had.

**Listed with the chats.** It shows the name it gives itself, and until
then "Explain #12", or "Explain app#12" when the project has several repos
(`explainLabel`), which stays on its second line. It has Generalist's
emblem and no **Rename**, and the actions of a talk: **Model and effort**,
**Stop**, **Remove**, and **Restart** under Done ([[chats-and-talks]]). It
survives a restart of the app. A change of model or effort passes its brief
and both allow rules again, since `--resume` keeps the conversation and not
the brief or the allow rules, and its record follows the new session
(`replaceExplainer`, [[models-and-effort]]). While it runs it is an open
agent of the project ([[project-activity]]), and a permission prompt of it
is a notification, as a chat's is ([[notifications]]).

## Decisions

- 2026-12-21 (#305): the app writes each agent's output to files before
  every click, and the explainer reads them under one Read rule for the
  team's folder. It runs no `claude logs` of its own, so it needs no allow
  rule for a command on another session and has no way to reach one. It is
  written again on a click that only opens the explainer too, so a later
  question is answered from fresh output, and the prompt says so. Ruled out:
  the status command's allow rule as well, not needed since `status.json`
  holds the whole timeline, and a Read rule needs no program path in the
  prompt.
- 2026-12-21 (#305): it only reads and explains, and acts on nothing:
  nudging, commenting or restarting is your call or the nudge buttons' of
  #299. Ruled out, as out of scope: an explainer that acts, and one the app
  starts by itself when a team turns stuck.
- 2026-12-21 (#305): "running" is `isActive`, starting or running, set on
  the view as `canExplain`, so the window decides nothing. Whether a click
  starts or opens is the pure `explainAction`, unit tested; a talk's rule
  stays inline in `startTalk`. Ruled out: a new error class for a team that
  is not running, which only a race reaches; it is `UnknownAgentError`.
- 2026-12-21 (#305): an untrusted folder is asked about, as for a talk.
  Ruled out: starting without the trust prompt because a running team's
  agents already run in the base folder, since the message for a folder
  still not trusted says "to be asked again", which would not be true.
- 2026-12-21 (#305): no allow rule for `gh`. The explainer reads the issue
  and the pull request as a talk does, with your own permission settings.

Why it has its own list in the record, not a talk's with a team, is on
[[chats-and-talks]]. Why it is on every running team, not only a stuck
one, is on [[stuck]].

## Gotchas

- Not checked by hand: what the real `claude logs` prints, how much of it,
  and how a line redrawn in place looks ([[claude-code-sessions]]).
  `logsText` turns every carriage return into a line break, so a line
  redrawn in place may show once per redraw.
- Not checked by hand: whether the Read rule for the team's folder also lets
  the explainer list the output folder with no prompt, not only read a file
  it is given by name ([[claude-code-permissions]]). It has to find the
  files in `output/` itself.
- Only a session whose name is an explainer's counts as one
  (`isExplainSessionName`), so a record that names a chat's session is
  forgotten on the next click, and a new explainer starts.
- An end-to-end project's id is its folder's name, so the explainer of
  `setup()`'s project is `hecaton-work-3-explain` ([[end-to-end-setup]]).

## Known debt

- 2026-12-21 (#520): second copies, each of a talk's: `isExplainSessionName`
  and `explainLabel` in `src/main/sessions/explainers.ts`,
  `explainerSessions` and `explainStarts` in `src/main/sessions/agents.ts`,
  and `addExplainer`, `forgetExplainer` and `replaceExplainer` in
  `src/main/sessions/role-agents.ts`. A third kind of chat about something
  would make each of them three.
- 2026-12-21 (#520): `outputFileName` throws for an agent id over 64
  characters. `ROLE_NAME` in `src/main/roles/format.ts` puts no limit on the
  length of your own role's name, and one such id fails the whole Explain,
  not only its own file.
- 2026-12-21 (#520): a refused retry says nothing. If the team stops while a
  trust prompt is open, the retry is refused with no message, because
  `terminalExited` in `src/main/sessions/agents.ts` reports only a
  `RoleRefusedError`.
- 2026-12-21 (#520): comments in `src/main/sessions/agents.ts` that name
  only chats, talks and role agents, where explainers count too: above
  `requireChat` and `sync`, in `terminalExited`, and the doc of `noteStops`.
- 2026-12-21 (#520): no window test hides **Explain** when `canExplain` is
  false. The main process's test covers the decision, and
  `e2e/explain.spec.ts` the button.
- 2026-12-21 (#520): every click waits for `claude logs` of every agent of
  the team, all at once and up to 30 seconds each, also a click that only
  opens the explainer.
