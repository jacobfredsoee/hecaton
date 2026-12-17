---
title: Chat names
summary: The name a chat shows, the one you give it with Rename and the one it gives itself with the chat-name command, which wins, and how each is kept and forgotten.
updated: 2026-12-17
---

## What it does

A chat ([[chats-and-talks]]) is called "Chat N" until it names itself or you
give it a name. You give it one with **Rename** (#115). It names itself from
what it is about by running the chat-name command, `hecaton-chat-name`, the
way an agent of a team reports (#144). A name you give always wins. Talks,
agents from the agent bar and the agents of a team keep the names the app
gives them ([[session-names]]).

## Where the code is

- `src/main/sessions/agents.ts`: `chatNumber`; on `AgentService`,
  `renameChat`, `chatNamesRead` and `newChat`, and the private
  `writeChatBrief`.
- `src/main/sessions/role-agents.ts`: `RoleAgentStore`, with each chat's
  name, own name and key.
- `src/main/sessions/chat-names.ts`: `CHAT_KEY`, `chatBrief`,
  `parseChatNameFile`, `readChatNames` and `ChatNameWatcher`.
- `src/cli/chat-name.ts`: the chat-name command's `main`.
  `src/cli/chat-name-args.ts`: `CHAT_NAME_USAGE`, `CHAT_NAME_FILE` and
  `parseChatNameArgs`.
- `src/main/events/command.ts`: `chatNameCommandLine` and
  `chatNameAllowRule`. `src/main/events/tokens.ts`: `newToken`, which makes
  a chat's key. `src/main/platform/paths.ts`: `chatNamesDir`,
  `chatNameFile` and `agentBriefFile`.
- `src/shared/agents.ts`: `CHAT_NAME_MAX`, `chatName`, and `AgentView.label`
  and `canRename`.
- The window: `NameField` in `src/renderer/src/agents/AgentsPane.tsx`.
- Tests: `chat-names.test.ts`, `agents.test.ts` and `role-agents.test.ts` in
  `src/main/sessions/`, `src/shared/agents.test.ts`,
  `src/cli/chat-name-args.test.ts`; end to end, `e2e/rename.spec.ts` and
  `e2e/chat-name.spec.ts`.

## How it works

**Names you give chats (#115).** **Rename** on a chat gives it a name of
your own (the field is on [[agents-pane]]). The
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
the new session. **Remove** forgets it.

**Chats name themselves (#144).** The chat knows what it is about, so it
names itself by running a command.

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
- `ChatNameWatcher` watches `chat-names/` with `watchFolder`
  ([[watching-a-folder]]): it reads it 100 ms after a change, and every 10
  seconds in case the file system gives no notice. A name it reads follows the rules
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

**The chat-name command.**

```
hecaton-chat-name --file <its name file> "<a name of a few words>"
```

It is built to `out/cli/chat-name.cjs`, next to `report.cjs`, and run the
same way ([[report-command]]). The brief gives the command line with
`--file` filled in (`chatNameCommandLine`); the chat adds the name at the
end, in quotes. The command checks that `--file` is an absolute path to a
file named `<32 hex characters>.json` (`CHAT_NAME_FILE`), and that the name,
one argument, made one line, trimmed and cut at 60 characters (`chatName`),
is not empty. On a mistake it says what to fix, exits 2 and writes nothing;
when the file's folder does not exist it says so and exits 1
([[agent-commands]]). Then it writes `{ "name": "..." }` to a temporary
file, readable by you only, renames it over the name file, prints
`Named this chat: <name>` and exits 0. It never creates folders. It has no
token: the key in the file's name already ties it to one chat, and like a
report's token it guards only against mistakes.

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

- 2026-12-16 (#341): the comment on `'agents.rename'` in
  `src/shared/ipc.ts` says an empty name takes a chat back to "Chat N". It
  leaves out that the chat shows the name it gave itself, if it has one
  (#144).
