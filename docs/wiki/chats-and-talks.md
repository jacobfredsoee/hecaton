---
title: Chats and talks
summary: Chats, talks, explainers and agents from the agent bar once they stop, Done and when each stopped, talks about an issue, and explainers in short. The names they show are on chat-names, and explainers in full on explainers.
updated: 2026-12-22
---

## What it does

A chat is a session with no role that you start from the agent bar
(Generalist). A talk (#123) is a chat about one issue, started from the
issue view. An explainer (#305) is a chat about one running team, started
with **Explain** on its heading ([[explainers]]). They, and the agents you
start from the agent bar with a role (#201), are the sessions the app starts
outside a team. Each is recorded in `agents/<project-id>.json`
([[data-on-disk]]), listed in the agents pane while it runs and under
**Done** once it stops, and can be restarted from there.

A chat is called "Chat N" until it names itself or you give it a name.
The others name themselves too, and show "Worker 2", "Talk #12" or
"Explain #12" until they do ([[chat-names]]). What every session shares,
its start and its name among them, is on [[sessions]] and
[[session-names]].

## Where the code is

- `src/main/sessions/agents.ts`: `agentGroup` and `RESUME_GRACE_MS`; on
  `AgentService`, `view`, `stopSession`, `removeSession`, `resumeSession`,
  `newChat` and `talk`, and the private `noteStops`, `startTalk` and
  `restartOnModel`.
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
- `src/shared/agents.ts`: `AgentView.talkAbout`.
- The window: `AgentRow` and `DoneGroup` in
  `src/renderer/src/agents/AgentsPane.tsx`, `DoneArea.tsx`,
  `src/renderer/src/terminals/TerminalPane.tsx`, and `IssueTalk` and
  `TalkAction` in `src/renderer/src/issues/IssueView.tsx`.
- Tests: `agents.test.ts`, `done.test.ts`, `role-agents.test.ts` and
  `talks.test.ts` in `src/main/sessions/`; end to end, `e2e/agents.spec.ts`,
  `e2e/talk.spec.ts` and `e2e/agents-scroll.spec.ts`.

## How it works

**Stopped (#102).** A chat, a talk, an explainer or an agent from the bar
whose session is stopped, by **Stop** in the app or in any other way, is
listed under **Done** in the agents pane, not with what runs. `agentGroup`
decides: the session, and whether it is being restarted, in; the top list,
Done or nowhere out.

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
  team ([[stuck]]).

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
  new session ([[models-and-effort]]).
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
  agents pane then reads **Start talk** ([[sessions]]).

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

- 2026-12-21 (#305): an explainer is kept in its own `explainers` list in
  `agents/<project-id>.json`, by team. Ruled out: a talk's record with a
  team id, since a talk is one per issue and `addTalk` replaces any record
  with the same issue key, so a talk and an explainer on the same issue
  would have replaced each other. The cost is second copies of the talk's
  code, listed under Known debt on [[explainers]].

The decisions about the names of chats and the other sessions are on
[[chat-names]].

## Gotchas

Nothing yet.

## Known debt

- 2026-12-17 (#424): `RoleAgentStore` in `src/main/sessions/role-agents.ts`
  keeps a project's writer in its `writers` map after the project is
  removed, as it keeps its last write in the `writes` map. A few closures,
  no harm.
