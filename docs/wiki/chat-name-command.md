---
title: The chat-name command
summary: The chat-name command, with which every session the app starts names itself: the brief that gives it the command, a chat's own or the naming part at the end of every other brief, its allow rule, and what the command checks and writes.
updated: 2026-12-22
---

## What it does

Every session the app starts names itself by running the chat-name command,
`hecaton-chat-name`, with its own name file (#144, #532). Its brief gives it
the command line and says when to run it, and it starts with the command's
allow rule, so naming never stops on a permission prompt. Which sessions
name themselves, and what the app does with the name, is on [[chat-names]].

## Where the code is

- `src/cli/chat-name.ts`: the command's `main`.
  `src/cli/chat-name-args.ts`: `CHAT_NAME_USAGE`, `CHAT_NAME_FILE` and
  `parseChatNameArgs`.
- `src/main/events/command.ts`: `chatNameCommandLine` and
  `chatNameAllowRule`. `src/main/platform/paths.ts`: `chatNameFile` and
  `agentBriefFile`.
- `src/main/sessions/chat-names.ts`: `chatBrief`, a chat's brief, and
  `namingPart`, the naming part of every other session's brief.
- `src/main/sessions/agents.ts`, on `AgentService`: the private `naming`,
  the command line and allow rule for a key, and `writeNamingBrief`, the
  brief of a chat, a talk or an explainer.
- `src/main/roles/bar-brief.ts`: `barBrief` and `builtBarBrief`, with the
  private `withNaming` and `startedFromBar`, for an agent from the agent bar.
- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`: the private
  `writeNamedBrief`, which every team agent's brief goes through, and
  `allowedTools` ([[agent-start]]).
- Tests: `src/cli/chat-name-args.test.ts`,
  `src/main/sessions/chat-names.test.ts` and
  `src/main/roles/bar-brief.test.ts`; end to end, `e2e/chat-name.spec.ts`
  and `e2e/agent-name.spec.ts`, where the fake `claude` runs the built
  command from the brief ([[fake-agents]]).

## How it works

**The brief.** A brief is passed with `--append-system-prompt-file`, so it
is not part of the conversation. It gives the command line with `--file`
filled in for the session's own name file, `chat-names/<key>.json`
(`chatNameCommandLine`), and the session adds the name at the end, in
quotes.

- A chat's whole brief is `chatBrief`: as soon as you know what this
  conversation is about, usually from the first request, name it in a few
  words by running the command; run it again only when the conversation
  moves to a clearly different subject; do not mention the name or the
  command unless asked.
- Every other session gets `namingPart`, a `## Your name` part that says
  the same of its work, never "You are a chat". The app adds it after the
  rest of the brief, after Skills ([[briefs]]), so a role of your own needs
  no change to its file: `withNaming` for an agent from the bar, and
  `writeNamedBrief` for every agent of a team, a question librarian's brief
  too. A talk's and an explainer's whole brief is the naming part, written
  by `writeNamingBrief` to `briefs/<project-id>/<session-name>.md`.
- An agent of a team is told to name its own part of the work, such as
  "Retry backoff tests", not the issue, since its team's heading shows the
  issue's title already (`namingPart` with `team`).
- The brief the app builds for a role with a step from the agent bar keeps
  "Run no report command", and adds that the one command of the app it runs
  is the one under "Your name" (`startedFromBar`).
- A session with no key, one from before its kind named itself, gets no
  naming part.

**The allow rule.** `chatNameAllowRule`, `Bash(<program> *)`, is given next
to the session's other rules ([[sessions]]), at every start: a chat's, an
agent from the bar's, a talk's and an explainer's from `naming`, and a team
agent's from `allowedTools` when it has a `nameKey`. A restart on another
model gives it again, since `--resume` does not keep the rules
([[models-and-effort]]).

**The command.**

```
hecaton-chat-name --file <its name file> "<a name of a few words>"
```

It is built to `out/cli/chat-name.cjs`, next to `report.cjs`, and run the
same way ([[report-command]], [[building-agent-commands]]). It checks that
`--file` is an absolute path to a file named `<32 hex characters>.json`
(`CHAT_NAME_FILE`), and that the name, one argument, made one line, trimmed
and cut at 60 characters (`chatName`), is not empty. On a mistake it says
what to fix, exits 2 and writes nothing; when the file's folder does not
exist it says so and exits 1 ([[agent-commands]]). Then it writes
`{ "name": "..." }` to a temporary file, readable by you only, renames it
over the name file, prints `Named this chat: <name>` and exits 0. It has no
token: the key in the file's name already ties it to one session, and like a
report's token it guards only against mistakes.

## Decisions

- 2026-12-22 (#532): the naming part is added by the app after the rest of
  every brief, so roles of your own get it with no change to their files.
  Ruled out: writing it into each role file.
- 2026-12-22 (#532): a question librarian's naming part comes from
  `writeNamedBrief`, as every team agent's does, not from `questionBrief`.
  Ruled out: adding it inside `questionBrief`, which gave the question
  librarian the part twice, since `agent-start` adds it to every team
  agent.
- 2026-12-22 (#532): "make the folder, then build the command line" is left
  as two copies, `AgentService.naming` and `TeamAgentStarts.writeNamedBrief`,
  since the two modules get their paths in different ways. Ruled out: one
  helper for two copies, under the rule of three.

## Gotchas

- The command never creates folders, so the app makes `chat-names/` before
  it writes a brief that names a file there (`naming`, `writeNamedBrief`).
- It prints "Named this chat" for a session of any kind. The issue left the
  wording to the worker, who kept it.
- Skills no longer ends a brief: the naming part does ([[briefs]]).

## Known debt

Nothing yet.
