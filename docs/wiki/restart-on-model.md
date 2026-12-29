---
title: Restarting on another model or effort
summary: How Model and effort restarts an agent on another model or effort, when it does, which conversation it resumes, its own, the one it was copied from or none, and when it refuses.
updated: 2026-12-29
---

## What it does

Typing `/model` into a session asks a question on screen
([[claude-code-models-and-effort]]), so the app never changes a running
session that way. **Model and effort** on an agent restarts it instead,
once it is idle: a new session under the same name, on the new model and
effort, on the conversation the old one held, or with none when it has had
no message yet. It works for a chat, a talk, an explainer, an agent from the
agent bar and a team's agent. Where a model and effort come from, and the
fields you choose them with, are on [[models-and-effort]].

## Where the code is

- `src/main/sessions/agents.ts`, on `AgentService`: `changeModel`,
  `applyModelChanges`, `applyModelChange` and `restartOnModel`, with
  `modelChanges`, the pending changes; and `whenToRestart`.
- `src/main/pairs/service.ts`: `restartOnModel` and `restartAgentOnModel`
  for a team's agent, and the `model-changed` event. The start is
  `TeamAgentStarts.resumeOnModel` in `src/main/pairs/agent-start.ts`
  ([[team-agent-starts]]).
- `src/main/sessions/runner.ts`: `SessionRunner.conversationToResume`, the
  conversation a restart continues (#573). `ClaudeBackgroundRunner` in
  `src/main/sessions/claude.ts` answers it from Claude Code's own files in
  `claudeDir` (`ClaudeRunnerOptions`, your `~/.claude`), with
  `transcriptFile`, and `parseCopiedFrom` in `src/main/sessions/parse.ts`
  reads the job state. `startArgs` there adds `--resume` only when it is
  given.
- `src/shared/models.ts`: `pendingLine`. `ModelChanger` in
  `src/renderer/src/agents/AgentsPane.tsx` is the **Model and effort** dialog.
- Tests: `agents.test.ts`, `claude.test.ts` and `parse.test.ts` in
  `src/main/sessions/`, and `src/main/pairs/service.test.ts`, which set what
  `conversationToResume` answers with `FakeSessionRunner.conversations`
  ([[test-helpers]]); end to end, `e2e/effort.spec.ts`, which restarts a
  chat with no message, and `e2e/models.spec.ts`, which gives its chat one
  first with `scenario.converse` and resumes it.

## How it works

- It starts from the model and effort the agent was asked to run on, so
  changing one keeps the other. Empty means your default: no `--model` or
  `--effort`, even for an agent with a role.
- It does so only when the session is `idle` or stopped, by a fresh session
  list right before (`whenToRestart`: now, pending or gone). While it is
  `busy` or `waiting` the change shows as pending on the agent, naming what
  changes (`pendingLine`): "Restarts on sonnet when idle", "Restarts on high
  effort when idle". Nothing is typed and nothing is stopped meanwhile. The
  pending changes are tried again each time the session list changes, a
  newer change for the same agent replaces one, and they last while the app
  runs.
- Then, before anything is stopped, the app asks the session runner which
  conversation the restart continues (`conversationToResume`, #573). Claude
  Code writes a conversation only with its first message, and `--resume` of
  one it has not written fails after the start
  ([[claude-code-models-and-effort]]). The answer, in this order:
  - **Its own**, once its transcript is there,
    `~/.claude/projects/<folder>/<sessionId>.jsonl`
    ([[claude-code-sessions]]): `--resume <its sessionId>`.
  - **The one it was copied from.** A restart that resumes a session still
    listed makes a copy ([[glossary]]), which has no transcript of its own
    until its next message. Its job state, `~/.claude/jobs/<id>/state.json`,
    names its source in `copiedFromSessionId`, and if that one's transcript
    is there the restart uses `--resume <source>`. Only this one step is
    followed: the chain of copies does not grow, since `claude rm` deletes a
    job state and a removed session resumed comes back as itself.
  - **None**, for a chat or an agent from the agent bar changed before
    anyone wrote to it: the new session starts without `--resume`, and you
    see the same empty chat on the new model and effort.
- If it cannot tell, nothing is stopped: the agent keeps running on its old
  model and conversation, the change is dropped, and the project shows
  "Could not restart on <model>, <effort>: …" with the reason. A job state
  that is missing or is not a JSON object, or whose `copiedFromSessionId` is
  not text, gives "Could not tell whether it has a conversation, from its
  job state: …". A `copiedFromSessionId` that is text but not a session id
  is checked after that, when its transcript is looked for, and gives "Not a
  conversation's id: …".
- Only then does the app stop the session, start it again under the same
  name with the `--resume` chosen above, if any, and the new `--model` and
  `--effort`, and remove the old session, so the agent is listed once. A
  restart passes the effort again, since a start without `--effort` runs at
  your default, and so are an agent's brief, the brief of a chat (#144), a
  talk and an explainer (#532), with the same key for its name file, a
  role's skills folder, a project role's repo skills plugin (#538) and the
  allow rules, an explainer's Read rule and the chat-name command's among
  them (#305, #532), which a copy started with `--resume` does not keep, and
  which a start with no conversation needs as much ([[sessions]]). The
  record follows the new session with the name the agent gave itself
  ([[chat-names]]).
- A team's agent is restarted in its project's reconciler run
  (`restartAgentOnModel`), which asks `conversationToResume` before the stop
  too, so one that cannot tell is refused and left running. With no
  conversation, `TeamAgentStarts.resumeOnModel` starts it without `--resume`
  and with no first prompt ([[team-agent-starts]]). It records the new
  session, model and effort on the agent and writes a `model-changed` event
  with them. The window keeps showing the agent across the restart, although
  its session id is new.
- A session that is gone drops the change, for any agent, a team's too:
  "Could not restart on <model>, <effort>: its session is gone."

## Decisions

- 2026-12-29 (#573): a restart on another model or effort resumes the
  conversation the session runner names: its own once its transcript is
  there, else the source its job state names in `copiedFromSessionId`, else
  none, and then the session starts fresh with the same name, brief, key,
  skills and rules. Claude Code writes a conversation only with its first
  message, so a chat changed before it restarted into a copy that failed,
  after the app had removed the old session. `conversationToResume` returns
  the id to resume, not the issue's `hasConversation` boolean: a copy has no
  transcript until its own first message, so a boolean would start a second
  restart in a row fresh and lose the conversation with no error (the
  worker's hand check, agreed by the taskmaster). It follows the source one
  step only, since the chain cannot grow. Ruled out: watching for `failed`
  after the start and starting again without `--resume`, since the copy
  fails about 10 seconds after `claude --bg` returns and the old session is
  removed by then; and the app keeping its own note of whether a session
  ever had a message, a second truth next to Claude Code's.
- 2026-12-29 (#573): a job state that cannot be read refuses the restart
  and stops nothing. Ruled out: a fresh start, which would lose a copy's
  conversation, and resuming its own id, which fails for certain when it has
  no transcript. On 2.1.352 every listed session has a job state, so this
  happens only if Claude Code changes its layout.
- 2026-12-29 (#573): only `sessions/` reads Claude Code's files, behind
  `SessionRunner`, and the question is asked before the stop: in
  `AgentService.restartOnModel`, and for a team's agent in
  `PairService.restartAgentOnModel`, not inside `resumeOnModel`. A team's
  agent with no conversation restarts with no first prompt, as the issue
  says; it has one within seconds of its start, since it starts with a
  hand-off.

## Gotchas

- A pending change lives in memory only: it is lost when the app quits.
- A restart of a team's agent passes the brief file written at its start,
  not one written again ([[agent-start]]).
- Never restart with `--resume <its own sessionId>` without asking
  `conversationToResume`. A chat never written to, and a copy with no
  message since its restart, have no transcript under their own id, and the
  copy Claude Code starts then fails after `claude --bg` has returned, with
  nothing to tell the app but a `failed` state, which the agents pane shows
  as "failed" with its reason ([[chats-and-talks]]).

## Known debt

- 2026-12-29 (#575): the transcript folder rule, every character that is
  not a letter or a digit as `-`, is in two places: `transcriptFile` in
  `src/main/sessions/claude.ts` and the fake's `transcriptFile` in
  `test/fakes/fake-claude.cjs`, which plays Claude Code and cannot import
  TypeScript. Two copies are fine.
- 2026-12-29 (#575): how Claude Code names the transcript folder of a very
  long `cwd` or a Windows path is not checked. A folder named another way
  than `transcriptFile` names it reads as no transcript, so a session that is
  not a copy starts fresh and loses its conversation without an error. Base
  folders are short in practice.
- 2026-12-29 (#575): `conversationToResume` reads `~/.claude` and not
  `CLAUDE_CONFIG_DIR`, which fits the decision of #300 for the guard. With
  `CLAUDE_CONFIG_DIR` set, no job state is found and every **Model and
  effort** change is refused.
