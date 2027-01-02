---
title: Chats and talks
summary: Chats, talks, explainers and agents from the agent bar once they stop, Done and when each stopped, one Claude Code could not start, talks about an issue, and explainers in short. The names they show are on chat-names, and explainers in full on explainers.
updated: 2027-01-02
---

## What it does

A chat is a session with no role that you start from the agent bar
(Generalist). A talk (#123) is a chat about one issue, started from the
issue view. An explainer (#305) is a chat about one running team, started
with **Explain** on its heading ([[explainers]]). They, and the agents you
start from the agent bar with a role (#201), are the sessions the app starts
outside a team. Each is recorded in `agents/<project-id>.json`
([[data-on-disk]]), listed in the agents pane while it runs and under
**Done** once it stops, and can be restarted from there. One that Claude
Code could not start is under Done as "failed", with Claude Code's reason,
and has **Remove** and **Model and effort** but no **Restart** (#574).

A chat is called "Chat N" until it names itself or you give it a name.
The others name themselves too, and show "Worker 2", "Talk #12" or
"Explain #12" until they do ([[chat-names]]). What every session shares,
its start and its name among them, is on [[sessions]] and
[[session-names]].

## Where the code is

- `src/main/sessions/agents.ts`: `agentGroup`, `badgeFor` and
  `RESUME_GRACE_MS`; on `AgentService`, `view`, `stopSession`,
  `removeSession`, `resumeSession`, `newChat` and `talk`, and the private
  `noteStops`, `startTalk` and `restartOnModel`.
- A failed session's reason: `ClaudeBackgroundRunner.list` and
  `jobStateFile` in `src/main/sessions/claude.ts`, and `parseFailure` in
  `parse.ts` ([[claude-code-failed-sessions]]).
- `src/main/sessions/done.ts`: `stopTimes`, `sameStopTimes` and `doneOrder`.
- `src/main/sessions/role-agents.ts`: `RoleAgentStore`, with each record's
  talk, explainer and stop time: `addTalk`, which replaces any talk on the
  same issue, `forgetTalk`, for one whose session was removed outside the
  app, `replaceTalk`, on a change of model, and the same three for an
  explainer ([[explainers]]); `remove`, on **Remove**.
- `src/main/sessions/talks.ts`: `talkPrompt` and `talkLabel`, with the
  talk's session name ([[session-names]]).
- `src/main/sessions/explainers.ts`: an explainer's prompt, label, session
  name and `explainAction`, with the rest of its code on [[explainers]].
- `src/shared/agents.ts`: `AgentView.talkAbout` and `AgentView.failed`.
- The window: `AgentRow`, `FailureLine` and `DoneGroup` in
  `src/renderer/src/agents/AgentsPane.tsx`, `DoneArea.tsx`,
  `src/renderer/src/terminals/TerminalPane.tsx` with its `stopped` and
  `failed` props, set in `App.tsx`, and `IssueTalk` and `TalkAction` in
  `src/renderer/src/issues/IssueView.tsx`.
- Tests: `agents.test.ts`, `done.test.ts`, `role-agents.test.ts` and
  `talks.test.ts` in `src/main/sessions/`; end to end, `e2e/agents.spec.ts`,
  `e2e/talk.spec.ts` and `e2e/agents-scroll.spec.ts`.

## How it works

**Stopped (#102).** A chat, a talk, an explainer or an agent from the bar
whose session is stopped, by **Stop** in the app or in any other way, is
listed under **Done** in the agents pane, not with what runs. `agentGroup`
decides: a listed session, and whether it is being restarted, in; the top
list or Done out (#597).

- **Restart** on it attaches, which resumes the session on the same
  conversation ([[claude-code-sessions]]). It is back in the top list at
  once, as "starting" while Claude Code still lists it as stopped, for at
  most 30 seconds (`RESUME_GRACE_MS`). If the attach ends before the
  session runs, it goes back under Done. A failed one has no Restart
  (below).
- Stop's confirmation says where it goes: "Stop Chat 1? Its conversation is
  kept, and you can restart it from Done." Its terminal pane then says
  "Chat 1 is stopped. Its conversation is kept."
- A session removed outside the app is gone and listed nowhere: Claude Code
  no longer lists it, and `AgentService.view` starts from the listing, so
  it never reaches `agentGroup`.
- The listing keeps stopped sessions ([[sessions]]), so after the app
  restarts the same agents are under Done.
- A stopped team leaves the agents pane. Its agents are restarted from the
  team ([[stuck]]).

**Failed (#574).** Claude Code lists a session it could not start, such as
one started on a conversation that is gone (#573), with no status, as a
stopped one, but with `state: "failed"`. Attaching does not bring it back
([[claude-code-failed-sessions]]). Such a chat, talk, explainer or agent
from the bar:

- is under **Done**, as a stopped one (`agentGroup`), with the badge
  "failed" in place of "stopped" (`badgeFor`);
- shows "Claude Code: <reason>" on a muted line under its second line, cut
  at its end with all of it in its tooltip, and named "Why Chat 1 failed"
  (`FailureLine`). With no reason, the badge still says "failed" and there
  is no such line;
- offers **Remove** in place of **Restart**, whether it is selected or not;
- keeps **Model and effort**, which starts it again at once, as a stopped
  one, on the conversation `conversationToResume` names
  ([[restart-on-model]]). One that failed because its conversation was gone
  has no transcript, so it starts on no conversation, on the new model and
  effort;
- in the terminal pane, says "Chat 1 failed. Claude Code could not start
  it, and it cannot be restarted." with the reason under it, and no
  Restart ([[terminal-pane]]).

The main process sends it as `AgentView.failed`, `{ reason }`, with
`reason` null when it could not be read. The reason is Claude Code's own
words, from the session's job state, and is only ever shown as text. A
team's agent is not this: "failed" on it is a report ([[badges]]).

**When it stopped (#150).** Claude Code's listing has no stop time, so the
app keeps one, by which Done is ordered (`doneOrder`, see [[agents-pane]]).
The first listing that shows a session stopped that the listing before
showed running gives it the time of that listing. It is kept by session id in
`agents/<project-id>.json`, for every project, so it survives a restart of
the app. It is forgotten on **Remove** and on a **Model and effort** change
(a new session), cleared on Restart, and dropped once the session runs
again or is no longer listed. A session that stopped while the app was
closed has none, and Done places it by its start. `stopTimes` decides, from
the times kept, the listing before and this one.

**Talks (#123).** **Talk about it** on the issue view starts a talk: a
chat, a session with no role in the project's base folder, whose first
prompt points it at the issue. It stands in for the planner: in a project
with a role at the before step on, **Clarify** takes its place and starts
that role on the issue (#206). A talk already started stays in the agents
pane. The button, and **Open talk** once the issue has a talk, are on
[[issue-view]].

- The first prompt is fixed app text with only the issue's key filled in,
  never its title or description, and goes to `claude` as one item of the
  argument array:

  ```
  Read issue <owner>/<repo>#<n> on GitHub, with its comments and any issues it links to. Then tell me in a few lines what it asks for and what looks unclear or missing, and ask what I want to do with it. We may refine it, split it, or just talk it through. Do not change the issue or file new ones until I say so, and show me the change before you make it. Do not change any files.
  ```

  The agent reads the issue itself with `gh`. `talkPrompt` refuses anything
  that is not an issue key.
- It runs on your Claude Code default model and effort, with a brief that
  is only its naming part (#532, [[chat-name-command]]). **Model and effort**
  changes it afterwards, as for any chat, and its record follows it to the
  new session ([[restart-on-model]]).
- One talk per issue. The main process decides: while the record names a
  session that is listed, stopped or not, the button opens that one and
  starts nothing. A talk removed with **Remove** is
  forgotten, and so is one whose session was removed outside the app; the
  next click starts a new one. Two clicks at once start one talk.
- It is listed with the chats by the name it gives itself, and until then
  as "Talk #12", or "Talk app#12" when the project has several repos
  (`talkLabel`), which stays on its second line, with the same actions as
  a chat but **Rename**: **Model and effort**, **Stop**, **Remove**, and
  **Restart** under Done. It survives a restart of the app and a change of
  model, like a chat.
- A folder not trusted yet is asked about as for a chat; the button in the
  agents pane then reads **Start talk** ([[untrusted-folder]]).

**Explainers (#305).** **Explain** on a running team's heading starts an
explainer, a chat with no role in the project's base folder like a talk,
that reads the team's status, timeline, its agents' recent terminal output,
issue and pull request, says in a few lines where the team stands, and then
answers your questions. It only reads. One per team, as one talk per issue:
while its session is listed, stopped or not, Explain opens that one, and one
removed is forgotten. It is listed with the chats as "Explain #12", with the
actions of a talk. Before every click the app writes each agent's output to
files in the team's folder, which the explainer reads under one Read rule.
How it starts, its prompt and the output files are on [[explainers]].

## Decisions

- 2026-12-29 (#574): a failed session has no **Restart**, in its row or in
  the terminal pane, since the hand check showed that `claude attach`
  refuses one and leaves it failed. **Remove** takes Restart's place and
  shows whether or not the row is selected; a stopped row keeps Remove
  behind selection. Ruled out: Restart, which attached, ended at once and
  dropped the agent back under Done without a word. **Model and effort**
  stays, since #573 lets it start a session with no conversation to resume.
- 2026-12-29 (#574): one optional field, `AgentView.failed: { reason }`.
  Ruled out: a `failed` flag beside a nullable reason. A failed session with
  no reason still differs from a stopped one, and no other row needs a
  change.
- 2026-12-21 (#305): an explainer is kept in its own `explainers` list in
  `agents/<project-id>.json`, by team. Ruled out: a talk's record with a
  team id, since a talk is one per issue and `addTalk` replaces any record
  with the same issue key, so a talk and an explainer on the same issue
  would have replaced each other. The cost is second copies of the talk's
  code, listed under Known debt on [[explainers]].

The decisions about the names of chats and the other sessions are on
[[chat-names]].

## Gotchas

- No test restarts a failed session on another model: `e2e/effort.spec.ts`
  restarts a chat that has had no message, and `e2e/agents.spec.ts` only
  removes a failed one. What **Model and effort** does on a failed one is
  read from the code.

## Known debt

- 2027-01-01 (#603): `src/main/sessions/done.test.ts` checks a session that
  stops, runs and stops again only as separate steps of `stopTimes`: "keeps
  the time it first saw a running session listed as stopped" and "forgets
  the time of one that runs again, or is no longer listed". No test runs the
  whole sequence: the one named for it, which #594 removed, started from an
  empty map, so it did not either ([[needless-tests]]). `stopTimes` is
  pure, so the steps add up to the sequence.
- 2026-12-29 (#576): "Claude Code: <reason>" is written twice, in
  `FailureLine` in `src/renderer/src/agents/AgentsPane.tsx` and in
  `src/renderer/src/terminals/TerminalPane.tsx`.
- 2026-12-29 (#576): `AgentService.view` in `src/main/sessions/agents.ts`
  sets `failed` when the status is null, not when the agent is stopped and
  not being restarted. A failed session being restarted with Restart
  (`resumeSession`) would show its reason line in the top list. The window
  offers no Restart on one now.
- 2026-12-29 (#576): `resumeSession` in `src/main/sessions/agents.ts` does
  not refuse a failed session. Only the window leaves Restart out.
- 2026-12-29 (#576): a session about to fail is listed for about 11 seconds
  with no status and `state: "blocked"`, so it shows as "stopped" under Done,
  with Restart, until it is listed as failed
  ([[claude-code-failed-sessions]]).

- 2026-12-17 (#424): `RoleAgentStore` in `src/main/sessions/role-agents.ts`
  keeps a project's writer in its `writers` map after the project is
  removed, as it keeps its last write in the `writes` map. A few closures,
  no harm.
