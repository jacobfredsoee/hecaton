---
title: Chats and talks
summary: Chats, talks and agents from the agent bar once they stop, Done and when each stopped, the names of chats, the ones you give and the ones they give themselves, and talks about an issue.
updated: 2026-12-16
---

## What it does

A chat is a session with no role that you start from the agent bar
(Generalist). A talk (#123) is a chat about one issue, started from the
issue view. They, and the agents you start from the agent bar with a role
(#201), are the sessions the app starts outside a team. Each is recorded in
`agents/<project-id>.json` ([[data-on-disk]]), listed in the agents pane
while it runs and under **Done** once it stops, and can be restarted from
there.

A chat is called "Chat N" until it names itself or you give it a name. What
every session shares, its start and its name among them, is on [[sessions]]
and [[session-names]]. The chat-name command, which a chat runs to name
itself, is in section 12 of
[`docs/design.md`](../design.md#12-event-log-and-the-report-command) until
#271 moves it here.

## Where the code is

- `src/main/sessions/agents.ts`: `agentGroup`, `RESUME_GRACE_MS` and
  `chatNumber`; on `AgentService`, `view`, `stopSession`, `removeSession`,
  `resumeSession`, `renameChat`, `newChat`, `chatNamesRead` and `talk`, and
  the private `noteStops`, `writeChatBrief`, `startTalk` and
  `restartOnModel`.
- `src/main/sessions/done.ts`: `stopTimes`, `sameStopTimes` and `doneOrder`.
- `src/main/sessions/role-agents.ts`: `RoleAgentStore`, with each record's
  name, own name, key, talk and stop time.
- `src/main/sessions/chat-names.ts`: `CHAT_KEY`, `chatBrief`,
  `parseChatNameFile`, `readChatNames` and `ChatNameWatcher`.
  `src/main/events/command.ts`: `chatNameCommandLine` and
  `chatNameAllowRule`. `src/main/events/tokens.ts`: `newToken`, which makes
  a chat's key. `src/main/platform/paths.ts`: `chatNamesDir`,
  `chatNameFile` and `agentBriefFile`.
- `src/main/sessions/talks.ts`: `talkPrompt` and `talkLabel`, with the
  talk's session name ([[session-names]]).
- `src/shared/agents.ts`: `CHAT_NAME_MAX`, `chatName` and
  `AgentView.label`, `canRename` and `talkAbout`.
- The window: `AgentRow`, `NameField` and `DoneGroup` in
  `src/renderer/src/agents/AgentsPane.tsx`, `DoneArea.tsx`,
  `src/renderer/src/terminals/TerminalPane.tsx`, and `IssueTalk` and
  `TalkAction` in `src/renderer/src/issues/IssueView.tsx`.
- Tests: `agents.test.ts`, `done.test.ts`, `role-agents.test.ts`,
  `chat-names.test.ts` and `talks.test.ts` in `src/main/sessions/`,
  `src/shared/agents.test.ts`; end to end, `e2e/agents.spec.ts`,
  `e2e/rename.spec.ts`, `e2e/chat-name.spec.ts`, `e2e/talk.spec.ts` and
  `e2e/agents-scroll.spec.ts`.

## How it works

**Stopped (#102).** A chat, a talk or an agent from the bar whose session
is stopped, by **Stop** in the app or in any other way, is listed under
**Done** in the agents pane, not with what runs. `agentGroup` decides: the
session, and whether it is being restarted, in; the top list, Done or
nowhere out.

- **Restart** on it attaches, which resumes the session on the same
  conversation ([[claude-code-sessions]]). It is back in the top list at
  once, as "starting" while Claude Code still lists it as stopped, for at
  most 30 seconds (`RESUME_GRACE_MS`). If the attach ends before the
  session runs, it goes back under Done.
- Stop's confirmation says where it goes: "Stop Chat 1? Its conversation is
  kept, and you can restart it from Done." Its terminal pane then says
  "Chat 1 is stopped. Its conversation is kept."
- A session removed outside the app is gone and listed nowhere.
- The listing keeps stopped sessions ([[sessions]]), so after the app
  restarts the same agents are under Done.
- A stopped team leaves the agents pane. Its agents are restarted from the
  team ([`docs/design.md`](../design.md#11-pair-lifecycle), section 11).

**When it stopped (#150).** Claude Code's listing has no stop time, so the
app keeps one, by which Done is ordered (`doneOrder`, see section 16 of
[`docs/design.md`](../design.md#16-the-window) until #275 moves it). The
first listing that shows a session stopped that the listing before showed
running gives it the time of that listing. It is kept by session id in
`agents/<project-id>.json`, for every project, so it survives a restart of
the app. It is forgotten on **Remove** and on a **Model and effort** change
(a new session), cleared on Restart, and dropped once the session runs
again or is no longer listed. A session that stopped while the app was
closed has none, and Done places it by its start. `stopTimes` decides, from
the times kept, the listing before and this one.

**Names you give chats (#115).** **Rename** on a chat gives it a name of
your own (the field is in section 16 of
[`docs/design.md`](../design.md#16-the-window) until #275 moves it). The
name is one line, trimmed, at most 60 characters (`chatName`, which counts
an emoji as one). Saved empty, the
chat shows the name it gave itself again, or "Chat N". The app keeps it in
`agents/<project-id>.json` by session id and shows it wherever the chat's
name shows: the agents pane, the title above the terminal, "... is stopped.
Its conversation is kept." and what needs you. The name stays inside the
app: it is never passed to `claude`, and the session keeps its own name, by
which the app finds the chat. So the list stays sorted by session, and a
renamed chat keeps its place. The name is kept across a restart of the app,
a restart from Done and a **Model and effort** change, which carries it to
the new session. **Remove** forgets it. Agents from the bar, talks and the
agents of a team keep the names the app gives them.

**Chats name themselves (#144).** The chat knows what it is about, so it
names itself, the way an agent of a team reports: by running a command.

- Every new chat gets a random key of 32 hex characters, made by
  `newToken` and checked by `CHAT_KEY`, and a short brief, written
  to `briefs/<project-id>/<session-name>.md` and passed with
  `--append-system-prompt-file`, so it is not part of the conversation. The
  brief (`chatBrief`) gives it the chat-name command with its own name
  file, `chat-names/<key>.json`, and says: as soon as you know what this
  conversation is about, usually from the first request, name it in a few
  words by running the command; run it again only when the conversation
  moves to a clearly different subject; do not mention the name or the
  command unless asked. The chat starts with the command's allow rule, so
  naming never stops on a permission prompt ([[sessions]]). The key goes in
  `agents/<project-id>.json` with the chat.
- `ChatNameWatcher` watches `chat-names/`, and reads it every 10 seconds in
  case the file system gives no notice. A name it reads follows the rules
  for a name from **Rename**. An empty one is ignored, and the name the
  chat had stays. It is kept in `agents/<project-id>.json` by session, next
  to yours but apart from it.
- **A name you give with Rename always wins.** The order is: yours, then
  its own, then "Chat N".
- It is kept and forgotten like yours: across a restart of the app, a
  restart from Done (the same session, which keeps its brief) and a **Model
  and effort** change, which passes the brief again, with the same key, and
  carries the name and the key over. **Remove** forgets both and deletes the
  name file.
- Talks, agents from the bar and the agents of a team get no chat brief.

**Talks (#123).** **Talk about it** on the issue view starts a talk: a
chat, a session with no role in the project's base folder, whose first
prompt points it at the issue. It stands in for the planner: in a project
with a role at the before step on, **Clarify** takes its place and starts
that role on the issue (#206). A talk already started stays in the agents
pane. The button, and **Open talk** once the issue has a talk, are in
section 16 of [`docs/design.md`](../design.md#16-the-window) until #275
moves it.

- The first prompt is fixed app text with only the issue's key filled in,
  never its title or description, and goes to `claude` as one item of the
  argument array:

  ```
  Read issue <owner>/<repo>#<n> on GitHub, with its comments and any issues it links to. Then tell me in a few lines what it asks for and what looks unclear or missing, and ask what I want to do with it. We may refine it, split it, or just talk it through. Do not change the issue or file new ones until I say so, and show me the change before you make it. Do not change any files.
  ```

  The agent reads the issue itself with `gh`. `talkPrompt` refuses anything
  that is not an issue key.
- It runs on your Claude Code default model and effort, with no brief.
  **Model and effort** changes it afterwards, as for any chat, and its
  record follows it to the new session ([[models-and-effort]]).
- One talk per issue. The main process decides: while the record names a
  session that is listed, stopped or not, the button opens that one and
  starts nothing. A talk removed with **Remove** is
  forgotten, and so is one whose session was removed outside the app; the
  next click starts a new one. Two clicks at once start one talk.
- It is listed with the chats as "Talk #12", or "Talk app#12" when the
  project has several repos (`talkLabel`), with the same actions as a chat
  but **Rename**: **Model and effort**, **Stop**, **Remove**, and
  **Restart** under Done. It survives a restart of the app and a change of
  model, like a chat.
- A folder not trusted yet is asked about as for a chat; the button in the
  agents pane then reads **Start talk** ([[sessions]]).

## Decisions

- 2026-12-12 (#115): chats are renamed with **Rename** in the app, not
  with Claude Code's `/rename`, which changes the session's own name
  ([[claude-code-sessions]]): the chat would no longer match
  `hecaton-<project>-chat-<n>` and would drop out of the app.
- 2026-12-12 (#144): a chat names itself by running a command, since the
  app has nowhere else to take a name from. Claude Code's session list has
  no title ([[claude-code-sessions]]); what you type reaches the terminal
  key by key; and reading Claude Code's own conversation files would tie
  the app to an internal format. Ruled out: all three.

## Gotchas

- The name a chat gives itself is text from an agent, which the app reads
  as data ([[security]]).
- A chat started before #144 has no key: it gets no brief on a change of
  model, and stays "Chat N" until you rename it.

## Known debt

- 2026-12-16 (#341): the comment on `AgentsView.done` in
  `src/shared/agents.ts` says the one that finished first is at the top,
  but `doneOrder` puts the one that finished last at the top (#170).
- 2026-12-16 (#341): the comment on `'agents.rename'` in
  `src/shared/ipc.ts` says an empty name takes a chat back to "Chat N". It
  leaves out that the chat shows the name it gave itself, if it has one
  (#144).
