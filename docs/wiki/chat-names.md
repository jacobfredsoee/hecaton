---
title: Chat and agent names
summary: The name each session shows, the one it gives itself with the chat-name command, the one the app gives it, and for a chat the one you give it with Rename, which wins, where each shows, and how each is kept and forgotten. The command and the brief that gives it are on chat-name-command.
updated: 2026-12-27
---

## What it does

Every session the app starts names itself from what it is about, by running
the chat-name command, `hecaton-chat-name`, the way an agent of a team
reports ([[chat-name-command]]): a chat (#144), and since #532 an agent from
the agent bar of any role, every agent of a team, a question librarian
included, a talk and an explainer. Until it does, it shows the name the app
gives it: "Chat N", "Reviewer 2", "Worker", "Talk #12" or "Explain #12".

Only a chat can be given a name of your own, with **Rename** (#115), and a
name you give always wins. The session's own name in Claude Code never
changes ([[session-names]]).

## Where the code is

- `src/main/sessions/chat-names.ts`: `CHAT_KEY`, `parseChatNameFile`,
  `readChatNames` and `ChatNameWatcher`. The briefs and the command are on
  [[chat-name-command]].
- `src/main/sessions/agents.ts`: `chatNumber`; on `AgentService`,
  `renameChat`, `namesRead`, `removeSession` and the starts `newChat`,
  `newRoleAgent`, `talk` and `explain`; the private `newKey` and
  `restartOnModel`. `view` gives each agent its `label` and `what`.
- `src/main/sessions/role-agents.ts`: `RoleAgentStore`, with the key and own
  name of each chat, agent from the bar, talk and explainer: `nameKey`,
  `ownName`, `setOwnName`, `withKey`, and the private `named`, every record
  that can name itself. A chat's name from **Rename** is `chatName`.
- `src/main/pairs/record.ts`: an agent's `nameKey` and `ownName`, made by
  `newTeamAgent` ([[new-team-agent]]); `withOwnNames`, the record with the
  names read; `toPairView`. `src/main/pairs/service.ts`, on `PairService`:
  `namesRead`, the `'names'` request in `runOnce`, and `endTeam`.
- `src/main/index.ts`: the one `ChatNameWatcher`, whose `onNames` calls
  `AgentService.namesRead`, then `PairService.namesRead`.
- `src/main/notifications/needs.ts`: `teamAgentName`, a team agent in what
  needs you.
- `src/main/events/tokens.ts`: `newToken`, which makes a key.
  `src/main/platform/paths.ts`: `chatNamesDir` and `chatNameFile`.
- `src/shared/agents.ts`: `CHAT_NAME_MAX`, `chatName`, and `AgentView.label`,
  `what` and `canRename`. `src/shared/pairs.ts`: `PairAgentView.ownName`.
- The window: `NameField` in `src/renderer/src/agents/AgentsPane.tsx`.
- Tests: `chat-names.test.ts`, `agents.test.ts` and `role-agents.test.ts` in
  `src/main/sessions/`; `record.test.ts` and `service.test.ts` in
  `src/main/pairs/`; `src/main/notifications/needs.test.ts`;
  `src/shared/agents.test.ts`; end to end, `e2e/rename.spec.ts`,
  `e2e/chat-name.spec.ts` and `e2e/agent-name.spec.ts`.

## How it works

**Names you give chats (#115).** **Rename** on a chat gives it a name of
your own (the field is on [[agents-pane]]). The name is one line, trimmed, at
most 60 characters (`chatName`, which counts an emoji as one). Saved empty,
the chat shows the name it gave itself again, or "Chat N". The app keeps it
in `agents/<project-id>.json` by session id. The name stays inside the app:
it is never passed to `claude`, and the session keeps its own name, by which
the app finds the chat. So the list stays sorted by session, and a renamed
chat keeps its place. It is kept and forgotten as an own name is (below).
**Rename** is for chats only.

**Every session names itself (#144, #532).** The session knows what it is
about, so it names itself by running a command.

- **A key.** Each new session gets a random key of 32 hex characters, made by
  `newToken` and checked by `CHAT_KEY`, for its own name file,
  `chat-names/<key>.json`. A chat, an agent from the bar, a talk and an
  explainer keep it as `key` on their record in `agents/<project-id>.json`;
  an agent of a team as `nameKey` on its agent in the team's record
  ([[team-records]]), made with the agent by `newTeamAgent`.
- **The brief and the allow rule.** Its brief gives it the command for its
  own name file and says when to run it: a chat's whole brief, and for
  every other session a naming part at the end of its brief, which tells an
  agent of a team to name its own part of the work, not the issue. It
  starts with the command's allow rule. Both are on [[chat-name-command]].
- **Reading the names.** `ChatNameWatcher` watches `chat-names/` with
  `watchFolder` ([[watching-a-folder]]): it reads it 100 ms after a change,
  and every 10 seconds in case the file system gives no notice, and hands
  every name, by key, first to `AgentService.namesRead`, then to
  `PairService.namesRead`. A name follows the rules for a name from
  **Rename**; an empty one is ignored, and the name the session had stays.
  - `AgentService.namesRead` finds the record with the key (`withKey`) and
    keeps the name on it (`setOwnName`), next to a chat's name from Rename
    but apart from it.
  - `PairService.namesRead` puts a `'names'` request in the run of each
    project whose team records have a name that changed, and only those,
    since every name comes again every 10 seconds. The run carries it out
    first, with the pure `withOwnNames`, and saves each record that changed
    ([[reconciler]]).
- **What shows.** A chat: yours, then its own, then "Chat N". Every other
  session: its own, else the name the app gives it, "Reviewer 2", "Worker",
  "Talk #12" or "Explain #12" (`AgentView.label`). The name the app gives
  stays on the row's second line, as `what`, also once the agent has named
  itself ([[agents-pane]]).
- **Where it shows**: wherever the agent's name shows: the agents pane and
  Done, the title above the terminal, "... is stopped. Its conversation is
  kept.", the Stop and Remove dialogs and what needs you. In what needs you
  a team agent shows as its role with its name after it, "Worker (Mirror
  test plan) asks" (`teamAgentName`), since the sentence needs the role
  ([[notifications]]). Two places keep the role alone: "the worker session
  is gone", which is about the session the role runs in, and the team's
  timeline, whose lines are what the roles reported.
- **Kept** across a restart of the app, a restart from Done (the same
  session, which keeps its brief) and a **Model and effort** change, which
  passes the brief again with the same key, and the allow rule
  ([[models-and-effort]]). An agent from the bar's brief file, which holds
  its naming part, is passed as it is; a chat's, a talk's and an
  explainer's brief is written again (`restartOnModel`). Their record
  follows the new session with its key and name: `replace`, `replaceTalk`
  and `replaceExplainer` spread the old record, and `replaceChat` copies a
  chat's names and key. A team agent's `resumeOnModel` passes the brief
  file written at its start and the same allow rules.
- **Forgotten.** **Remove** of a chat, an agent from the bar, a talk or an
  explainer forgets the key and the name and deletes the name file
  (`removeSession`). When a team ends, `endTeam` deletes its agents' name
  files, which covers the clean-up after a merge, a team that clarifies
  and ends, and **Stop**. The names stay in the team's record.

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
- 2026-12-22 (#532): every session the app starts names itself, whatever its
  role, not only chats, because rows that said only their role, such as a
  "Reviewer" and a "Librarian" under Done, did not say what each was for.
  It replaces #174's "Names of their own for role agents" out of scope, and
  "talks, agents from the bar and the agents of a team get no chat brief".
  One way for every kind: the same command, name file, watcher and rules,
  and the store's helpers no longer care what kind of record they hold.
  How the brief gives it the command is on [[chat-name-command]]. Ruled
  out: a way of its own per kind of session; and **Rename** for anything
  but a chat, which can follow as an issue of its own.
- 2026-12-22 (#532): a team agent's name is written by a `'names'` request
  in its project's run, not straight to the store: a run loads the team's
  record and saves its own copy, so a name written in between would be
  lost. Only a project whose records have a name that changed is run.
  Ruled out: writing from the watcher.
- 2026-12-22 (#532): the new keys and names are optional fields, not
  nullable ones with a default, so files and test fixtures from before stay
  valid.

## Gotchas

- A name a session gives itself is text from an agent, which the app reads
  as data ([[security]]).
- A session started before its kind named itself, a chat before #144 or any
  other before #532, has no key: it gets no naming part, also on a change of
  model, and keeps the name the app gives it. A chat stays "Chat N" until
  you rename it.

## Known debt

- 2026-12-27 (#555): `e2e/rename.spec.ts`, "keeps the name across a model
  change, a restart from Done and of the app, and forgets it on Remove",
  failed once in a full end-to-end run, and passed alone and in the next
  full run. Not looked into.
- 2026-12-22 (#536): `removeSession` in `src/main/sessions/agents.ts` and
  `endTeam` in `src/main/pairs/service.ts` each delete a name file with
  `rm(file(key), { force: true }).catch(() => {})`. Two copies.
- 2026-12-22 (#536): a talk or an explainer dropped without **Remove**
  keeps its name file: one removed outside the app, which `forgetTalk` or
  `forgetExplainer` drops, and one that `addTalk` or `addExplainer`
  replaces, in `RoleAgentStore`. The file names nothing, since no record has
  its key, and does no harm.
- 2026-12-22 (#536): `PairService.namesRead` waits for a whole run of the
  project. A run that throws before it reaches the `'names'` request, such
  as on a failed `store.put`, never calls its `done`, so the
  `ChatNameWatcher`'s read never ends, and no name is read again until the
  app restarts. Other kinds of request behave the same way, and it is
  unlikely.
- 2026-12-22 (#536): in `RoleAgentStore.setOwnName`, a local `named` sits
  next to the private method `named`. It works, but reads twice.
