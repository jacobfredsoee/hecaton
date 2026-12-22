---
title: Session names
summary: The name the app gives each kind of session, the repo part, the numbers, why two kinds never get the same name, how the app knows whose a session is, and the names from before #140.
updated: 2026-12-22
---

## What it does

Every session the app starts gets a name of its own, given with `--name`
([[sessions]]). The name says that the session is the app's, which project
it belongs to, and what it is: a team's agent, a question librarian, a
talk, an explainer, a chat or an agent from the agent bar. Claude Code keeps
it as the session's own name ([[claude-code-sessions]]), and the app never
renames a session.

## Where the code is

- `src/main/pairs/naming.ts`: `repoPart`, `pairSessionName`, `agentId` and
  `escapeRegExp`.
- `src/main/pairs/record.ts`: `newTeamAgent`, which names a team's agent
  ([[new-team-agent]]). `src/main/pairs/service.ts`: `askLibrarian`, which
  adds a question librarian's `-q<n>`.
- `src/main/sessions/talks.ts`: `TALK_WORD`, `talkSessionName` and
  `isTalkSessionName`. `src/main/sessions/explainers.ts`: `EXPLAIN_WORD`,
  `explainSessionName` and `isExplainSessionName`.
- `src/main/sessions/agents.ts`: `chatNumber` and `roleAgentNumber`; on
  `AgentService`, `newChat`, `newRoleAgent`, `talk` and `explain`, which
  name a chat, an agent from the bar, a talk and an explainer.
- `src/main/sessions/role-agents.ts`: `RoleAgentStore`, which records the
  agents from the bar, the talks and the explainers in
  `agents/<project-id>.json` ([[data-on-disk]]).
- `src/main/sessions/runner.ts`: `SESSION_PREFIX`, `hecaton-`.
  `src/main/roles/loader.ts`: `RESERVED_NAMES`.
- Tests: `src/main/pairs/naming.test.ts`, `src/main/sessions/talks.test.ts`,
  `explainers.test.ts`, `role-agents.test.ts` and `agents.test.ts`, and
  `src/main/roles/loader.test.ts` for the reserved names.

## How it works

Every name is lower case, starts with `hecaton-` to mark the app's
sessions, then the project's id, so in the Hecaton project a worker is
`hecaton-hecaton-131-worker`.

| Session | Name |
| --- | --- |
| A team's agent | `hecaton-<project>-<number>-<role>`, such as `hecaton-memini-12-planner` or `hecaton-memini-12-taskmaster` |
| A question librarian (#220) | Its role's name with its id's `-q<n>`: `hecaton-<project>-<number>-librarian-q1` |
| A talk (#123) | `hecaton-<project>-<number>-talk` |
| An explainer of a team (#305) | `hecaton-<project>-<number>-explain`, as a team agent's whose role were `explain` |
| A chat | `hecaton-<project>-chat-<n>` |
| An agent from the bar with a role (#201) | `hecaton-<project>-<role>-<n>`, such as `hecaton-memini-worker-2` |

- **The repo part (#140).** In a project with several repos, a team's
  agent, a question librarian, a talk and an explainer have it after
  `<project>`:
  `hecaton-<project>-<repo>-<number>-<role>`.
  `repoPart` gives none for one repo, where it would only repeat the
  project; with several, the repo's slug, at most 40 characters, with
  `<project>-` taken off its front (`finansberegner-backend` in the project
  `finansberegner` is `backend`). The full slug is kept when what is left
  would be empty or the same as another repo's part, so two repos never get
  the same part.
- **Numbers.** A chat's is one past the highest chat listed. An agent from
  the bar counts per role and project from 1: one past the highest of that
  role recorded or listed.
- **Never the same name.** A team agent's, a talk's and an explainer's end
  in a word, a chat's and a bar agent's in a number. `chat`, `talk` and
  `explain` are reserved role names (`RESERVED_NAMES`, [[role-files]]),
  since a role so named would give the names of chats, talks or explainers,
  such as `hecaton-memini-12-talk` or `hecaton-memini-12-explain`.
- **Whose session.** A team's agent is found by the session id in its
  team's record ([[team-records]]), a chat by its name (`chatNumber`). An
  agent from the bar, a talk and an explainer are recorded in
  `agents/<project-id>.json`, and the app lists, stops, removes or resumes
  one only when that record names its session, and for a talk or an
  explainer only when its name is a talk's or an explainer's
  (`isTalkSessionName`, `isExplainSessionName`). So a session that merely
  has a matching name is never touched.
- **Reading a name back.** `chatNumber`, `roleAgentNumber`,
  `isTalkSessionName` and `isExplainSessionName` each match a name with a
  regular expression that holds the project's id, and `roleAgentNumber` the
  role's name too. Each is put into the pattern through `escapeRegExp`, so
  it matches only itself: the id `a.p` matches `a.p`, never `axp`.

## Decisions

- 2026-12-12 (#140): the repo part is left out in a project with one repo,
  where it only repeated the project (`hecaton-memini-memini-12-worker`).
  Sessions started before keep their names (see Gotchas).
- 2026-12-22 (#519): one `escapeRegExp` in `naming.ts`, the file that
  gives the session names, puts a project id into every pattern that reads a
  name back, in place of a private copy in each of `agents.ts`, `talks.ts`
  and `explainers.ts`. So a fix to it reaches chats, agents from the bar, talks
  and explainers at once. It escapes the same characters the copies did, so
  no name matches differently. Ruled out: a broader or narrower escape, a
  change of behaviour the issue did not ask for.

## Gotchas

- **Names from before #140 stay.** Until #140 every team agent and talk had
  the repo part, also in a project with one repo. A session keeps the name
  it was started with: a team keeps its agents' session names in its record
  and starts them again with those, and `isTalkSessionName` takes a talk's
  name with or without the repo part.
- An agent from the bar gets the number one past the highest recorded or
  listed, so once the highest is removed, its number can come back.

## Known debt

- 2026-12-22 (#523): the doc comment of `escapeRegExp` in
  `src/main/pairs/naming.ts` is one line of about 100 characters, where the
  file's other comments wrap near 80, and "Text as a regular expression
  matches it literally" reads awkwardly. Something like "Escapes `text` so a
  regular expression matches it literally, such as a project id in a session
  name's pattern." would be clearer.
