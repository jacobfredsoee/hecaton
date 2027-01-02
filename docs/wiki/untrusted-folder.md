---
title: An untrusted folder
summary: What the app does when Claude Code will not start a session in a folder it does not trust, from a chat to a team's start on an issue: the trust terminal, the trust box's button, the retry, what is said when the folder is still not trusted, and which starts never ask.
updated: 2027-01-02
---

## What it does

Claude Code starts a background session only in a folder it trusts, and
`claude --bg` refuses any other. A new clone is one: a folder inside a
trusted folder is trusted, but a git repo inside one is not
([[claude-code-sessions]], "The trust prompt", #533). Every session starts in
the project's base folder ([[sessions]]), so a new project meets this at its
first start.

The app then opens an interactive `claude` in a terminal in the folder
Claude Code names, the trust terminal ([[glossary]]), where you answer
Claude Code's own trust prompt. Once you accept, a button next to it, or
the end of that terminal, starts what you started, with no second press
where you started it. The app never marks a folder trusted itself, such as
by writing to Claude Code's settings.

Five starts ask: a chat and an agent of a role from the agent bar
([[agent-bar]]), a talk ([[chats-and-talks]]), an explainer
([[explainers]]), and a team's start on an issue, from Start, Clarify or the
queue (#618).

## Where the code is

- `src/main/sessions/agents.ts`, on `AgentService`:
  - `startInBaseFolder`, the start of a chat, a talk, an explainer or an
    agent from the bar, and `startTeamAgent`, the start of a team's first
    agent for `PairService` (#618);
  - `askToTrust` and `trusted`, which both share: open the trust terminal or
    say the folder is still not trusted, and close it once a start goes
    through; `openTrust`, the one that is open;
  - `startWaiting`, the trust box's **Start team**, and `terminalExited`,
    the end of the trust terminal.
- `src/main/sessions/trust.ts`: what waits, as data: `TrustWaiting`,
  `OpenTrust` and `ChatStart`, and the pure `trustView` and
  `stillNotTrusted`.
- `src/main/pairs/service.ts`, on `PairService`: the option
  `PairServiceOptions.trust`, which `src/main/index.ts` sets to the
  `AgentService`; the private `startTeamAgent`, `teamWaiting` and
  `firstSession`; and `StartAsked`, the request that `ask` and `askClarify`
  ask again.
- `parseNotTrusted` in `src/main/sessions/parse.ts`,
  `WorkspaceNotTrustedError` in `runner.ts`, and in `src/shared/agents.ts`
  `trustStartLabel` and `AgentsView['trust']`, the trust box as sent.
- The window: `TrustActions` in `src/renderer/src/agents/AgentsPane.tsx`,
  the trust box's button, and in `useAgentStarter.ts` the starts it calls:
  `startTrustedChat`, `startTrustedRole`, `startTalk`, `startExplainer` and
  `startTrustedTeam`.
- IPC: `agents.startWaiting { projectId }`, for **Start team**. The other
  buttons send their own start's request again.
- Tests: `trust.test.ts` and `agents.test.ts` in `src/main/sessions/`; the
  block "PairService: a base folder Claude Code does not trust (#618)" in
  `src/main/pairs/service.test.ts` ([[pair-service-tests]]);
  `src/main/ipc/handlers.test.ts` and `src/shared/agents.test.ts`; end to
  end, `e2e/agent-bar.spec.ts`, `e2e/agents.spec.ts` and
  `e2e/team-trust.spec.ts`.

## How it works

**The prompt.** When `claude --bg` refuses a folder, `parseNotTrusted`
reads the folder from its output and the runner throws
`WorkspaceNotTrustedError`. The start then opens an interactive `claude`
there, without the session markers ([[sessions]], "The environment"). The
agents pane shows it as **Trust this folder**, marked "needs you", with a
button under it that starts what waits, named by `trustStartLabel`:

| What waits | Button | Where to start it again (`askAgain`) |
| --- | --- | --- |
| A chat | **Start chat** | Choose Generalist in the agent bar |
| An agent of a role from the bar | The role's title, such as **Start Worker** | Choose Worker in the agent bar |
| A talk | **Start talk** | Choose Talk about it on the issue |
| An explainer | **Start explainer** | Choose Explain on the team |
| A team's start (#618) | **Start team** | Press Start on the issue, or Press Clarify on the issue |

A chat, a talk, an explainer and an agent from the bar select the trust
terminal at once. A team's start does not: Start on an issue selects no
agent, and Clarify selects its planner only once it runs (`useIssueStart`,
[[issue-view]]), so you click **Trust this folder**.

**Trying again.** The button, or the end of the trust terminal
(`terminalExited`), tries the start once more, without asking again
(`waiting.retry()`). Choosing Yes does not end the interactive `claude`
([[claude-code-sessions]]), so after Yes you press the button, and the
trust terminal closes once the start goes through (`trusted`).

**Still not trusted.** `stillNotTrusted` says so:

- While the trust terminal is open, as after pressing the button before
  choosing Yes: "Claude Code does not trust <folder> yet. Choose Yes in the
  terminal, then press Start chat.", with the button the box shows.
- Once it has ended, as after No, the default answer: "Claude Code still
  does not trust <folder>. Choose Generalist in the agent bar, to be asked
  again.", with the table's `askAgain`.

A chat, a talk, an explainer and an agent from the bar say it in the agents
pane. A team's start says it in the pane and on the issue too. Every start
through `startInBaseFolder` or `startTeamAgent` first clears the pane's
message, so an earlier "still not trusted" goes once a start works.

**A team's start (#618).** Start, Clarify and a start from the queue start a
team's first agents through `PairServiceOptions.trust`, which is
`AgentService.startTeamAgent`, so `PairService` opens no terminal itself.
When Claude Code refuses:

- The team that could not start stays failed and frees its slot, with the
  text as its error: "Claude Code does not trust <folder> yet. Choose Yes in
  the terminal, then press Start team." The issue shows the team's record as
  "Could not start: <text>" ([[issue-view]]).
- The trust terminal opens with the `TrustWaiting` of `teamWaiting`: `what`
  is "team", `view.team` the issue key, and `askAgain` names the button that
  was pressed, Start or Clarify.
- Its `retry()` is a new Start with the same request, `StartAsked`: the
  issue, `force`, `whenUnblocked` and `auto`, with `promptForTrust: false`.
  It goes through the reconciler, so it obeys the cap, the queue and the
  blockers like any Start ([[reconciler]]). A queued team's request is
  built from its record's `startAnyway` and `autoQueued`, and Clarify's is a
  new Clarify.
- Roles, models and checkout come from the project's settings, as on any
  Start, so they are the same unless you changed the settings meanwhile.
- The new team replaces the failed one on the issue, and `retry()` gives
  back the session of its first agent (`firstSession`), which **Start team**
  selects.

**Which starts ask.** Only a team's first agents, from Start, Clarify or the
queue, go through `startTeamAgent`. A step's agent, a restart and a question
librarian start later in the same base folder, trusted by then. If Claude
Code refuses one anyway, none asks:

- a step's start, at build, review, after or a planning round, fails and is
  tried again after a minute (`retryStart`, [[team-agent-starts]]);
- a question librarian's start refuses the taskmaster's request, with
  "Could not ask a librarian: <why>";
- a Restart says why on the team in the agents pane, as any failed
  `pairs.restartAgent` does.

A `PairService` built without `trust`, as in most of its tests, fails a
team's start with the runner's own text, "Claude Code does not trust
<folder> yet. Run claude there once and accept the prompt."
(`WorkspaceNotTrustedError`).

**What waits is data (#384).** A start passes a `TrustWaiting` to
`startInBaseFolder` or `startTeamAgent`: its name in a failure message
(`what`), the fields the trust box shows (`view`), where to start it again
(`askAgain`) and its own `retry()`. `newChat`, `newRoleAgent`, `talk` and
`explain` each build one, and `PairService.teamWaiting` builds a team's.
`AgentService` keeps one `OpenTrust`, the trust terminal with its `waiting`,
while the prompt is open. Nothing in `AgentService` branches on the kind of
start, so a new start that can meet the prompt adds no branch there. The
window's `trustStartLabel` and `TrustActions` each still have one per kind.

## Decisions

- 2026-12-17 (#384): what waits for the trust prompt is a `TrustWaiting`
  that the start hands over, with its texts and its retry, and the state is
  one `OpenTrust`, in `trust.ts`. `startInBaseFolder` and `terminalExited`
  stay on `AgentService`, since they open terminals and emit views. Ruled
  out: a union of kinds with a branch for each in `agents.ts`, which needed
  four edits for a new start; moving those methods too, which would only
  move code.
- 2027-01-02 (#618): a team's start that meets the prompt fails and frees
  its slot, and the retry is a new Start with the same request, through the
  reconciler. Nothing has to survive an app restart whose trust terminal is
  gone. Ruled out: a half-started team that holds its slot while it waits on
  the prompt.
- 2027-01-02 (#618): `AgentService` keeps the one `OpenTrust`, and
  `PairService` reaches it through its optional `trust` option, with
  `startTeamAgent`, which shares `askToTrust` and `trusted` with
  `startInBaseFolder`. Ruled out: `PairService` opening terminals itself.
- 2027-01-02 (#618): **Start team** calls `agents.startWaiting`, which runs
  the open trust's `retry()`, since the window does not know the request.
  Ruled out: the window calling `pairs.start` or `pairs.clarify` with the
  issue key from the trust box, which would lose a Start anyway, a Start
  when unblocked or an auto queue start, and have a blocked issue refused.
- 2027-01-02 (#618): the retry takes roles, models and checkout from the
  project's settings. Ruled out: carrying over the failed team's
  `assignment`, whose checkout kind could be stale by then.
- 2027-01-02 (#618): a team's "still not trusted" goes on its record and in
  the agents pane, as a chat's does, so pressing **Start team** before
  choosing Yes says something where you pressed it. So a team's start clears
  the pane's message too.

## Gotchas

- The trust box's button starts only what waits there. Another start that
  meets the prompt while it is open, a chat or another issue's team, fails
  with "Choose Yes in the terminal, then press <button>" and is not
  remembered: start it again once the folder is trusted.
- Only Claude Code's "Workspace not trusted" line asks (`parseNotTrusted`).
  A folder given with `--add-dir` that is not trusted is refused with
  another line, "Added folder not trusted", which the app does not read, so
  it asks nothing for it ([[claude-code-plugins]]). The app starts no
  session with `--add-dir`.

## Known debt

- 2026-12-17 (#384): the fields the trust box shows, `talk`, `role`,
  `explain?` and, since #618, `team?`, are written three times:
  `TrustWaiting.view` in `src/main/sessions/trust.ts`, and
  `AgentsView['trust']` and the argument of `trustStartLabel` in
  `src/shared/agents.ts`. Filed as #620. In `trust.test.ts`, the test name
  "says where to start the start again" reads awkwardly.
- 2027-01-02 (#619): the first gotcha hits teams when auto queue starts
  several issues at once in a new folder, or after two quick Starts: the
  second team fails with "... then press Start team.", which retries only
  the first, and keeps that text after the terminal is gone.
- 2027-01-02 (#619): "Choose Yes in the terminal" also stays on a failed
  team's record after an app restart, with the terminal gone. Pressing
  Start asks again.
- 2027-01-02 (#619): after Start or Clarify the trust terminal is not
  selected at once, as after a chat's start (above). Clarify, which
  normally shows its planner, shows nothing until you click it.
- 2027-01-02 (#619): `AgentService.startTeamAgent` clears the agents pane's
  message on every team start, also a start from the queue in the
  background, so a chat's unrelated "could not start" can disappear.
- 2027-01-02 (#619): a retry from the end of the trust terminal that the
  reconciler refuses says nothing in the pane: `terminalExited` reports only
  a `RoleRefusedError`, as for an explainer whose team stopped
  ([[explainers]]).
- 2027-01-02 (#619): `agents.startWaiting` could serve the other four
  buttons too, which would take away the branch per kind in `TrustActions`
  (`AgentsPane.tsx`), a copy of `trustStartLabel`'s. Two copies, fine for
  now.
- 2027-01-02 (#619): `startTeamAgent` and `startInBaseFolder` in
  `agents.ts` are two copies of the same try, `trusted`, `askToTrust` shape.
  They differ in what a refusal returns. Fine at two.
- 2027-01-02 (#619): this page was split out of [[sessions]] when #618 made
  it too long. Six comments still cite `docs/wiki/sessions.md` for it and
  reach it through that page's pointer: `PairServiceOptions.trust` in
  `src/main/pairs/service.ts`, the opening comment of
  `src/main/sessions/trust.ts`, and in `src/main/sessions/agents.ts` those
  of `newRoleAgent`, `newChat`, `startInBaseFolder` and `startTeamAgent`.
