---
title: Hecaton wiki
summary: What Hecaton is, and one line per page of this wiki.
updated: 2026-12-15
---

# Hecaton

Hecaton is a desktop app that runs Claude Code sessions on your issues. You
pick an issue, it starts a team of agents on it, a worker and a reviewer by
default, they take the issue to an approved pull request, and the app merges
it. You watch and talk to every session in a terminal inside the app.

The name is short for the Hecatoncheires, the hundred-handed giants of Greek
myth: many hands on the work at once.

The design is being moved into this wiki, one part at a time (#221). What has
not moved yet is still in [`docs/design.md`](../design.md), the source of
truth for it until its part has moved. Its top says where each section goes.

## Pages

- [[goals-and-limits]]: what Hecaton is for, and the limits of its first version.
- [[glossary]]: the project's words, one term for one thing.
- [[decisions]]: the 43 numbered decisions and why, cited by number in code and issues.
- [[agent-start]]: how a team's agent gets its brief and its session, which start does what, and the one place to change it.
- [[approval]]: who approves a team's pull request, and where the count of agents whose approval counts is worked out.
- [[issue-list]]: how a project's open issues are grouped, and how a pair is matched to its issue's row.
- [[roles]]: the role library: where roles are loaded from, when they reload, and how code finds a role.
- [[team-records]]: what the app keeps about a team, where a new team record is built, and what a queued team, a pair and a team that clarifies each add.
- [[testing]]: where the tests and their helpers are, how a test reads a shipped skill, and how to tell a red `main` from your own failure.
