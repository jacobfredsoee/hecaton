# Hecaton

A desktop app that runs Claude Code sessions on your issues. Pick an issue and
Hecaton starts a worker and a reviewer for it, shows both in a terminal inside
the app, tells you when one of them needs you, and merges the pull request once
it is approved and green.

The name is short for the Hecatoncheires, the hundred-handed giants of Greek
myth: many hands on the work at once.

## Status

Not usable yet. The first milestone is a beta that can build the rest of the app
through itself. Progress is in the issues.

## Documents

- [`docs/design.md`](docs/design.md): what the app does and why
- [`CLAUDE.md`](CLAUDE.md): conventions and checks for working in this repo

## Requirements

- macOS
- [Claude Code](https://claude.com/claude-code), signed in
- The GitHub CLI `gh`, signed in
- git
