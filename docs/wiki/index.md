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

The design is being moved into this wiki, one part at a time (#221). What has
not moved yet is still in [`docs/design.md`](../design.md), the source of
truth for what the app does and why until its part has moved.

## Pages

- [[glossary]]: the project's words, one term for one thing.
- [[agent-start]]: how a team's agent gets its brief and its session, which start does what, and the one place to change it.
- [[approval]]: who approves a team's pull request, and where the count of agents whose approval counts is worked out.
- [[issue-list]]: how a project's open issues are grouped, and how a pair is matched to its issue's row.
- [[roles]]: the role library: where roles are loaded from, when they reload, and how code finds a role.
- [[testing]]: where the tests and their helpers are, and how to tell a red `main` from your own failure.
