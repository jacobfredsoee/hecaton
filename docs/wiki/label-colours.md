---
title: Label colours
summary: The colour of each label's pill: the fixed colours of labels with a meaning, the palette and hash for every other label, the text on the fill, and where the pills are drawn.
updated: 2026-12-17
---

## What it does

Each label is a pill filled in its colour, so an issue's labels can be told
apart at a glance (#125): in the issue list ([[issue-list]]), the issue view
([[issue-view]]), and the label filter, both its list of labels and the
chips of the active filter ([[label-filter]]). Labels with a meaning get a
fixed colour, every other label one from a palette, all from ColorBrewer's
12-class Paired. The rest of the window's colours are on
[[colours-and-themes]].

## Where the code is

- `src/renderer/src/theme/labels.ts`: `LABEL_MEANINGS`, the table below as
  data; `LABEL_PALETTE`; `labelColour`, a label's name in, a fill and a text
  colour out, or null for the grey pill; `textOn`, black or white for a
  fill; and the hash.
- `src/renderer/src/issues/LabelPill.tsx`: `LabelPill`, the one pill, used by
  `IssuesPane.tsx`, `IssueView.tsx` and `LabelFilter.tsx`.
- `src/renderer/src/styles.css`: `.issue-label`, the pill's shape and the
  grey pill, and `.filter-chip`.
- Tests: `src/renderer/src/theme/labels.test.ts`, which checks every colour
  against its text with `contrastRatio`.

## How it works

**Labels with a meaning.** A label's name is matched ignoring case, and the
first row that matches wins:

| Meaning | Labels | Colour |
| --- | --- | --- |
| Bug | `bug`, or `bug` after `type:`, `kind:`, `type/` or `kind/` (`type:bug`) | red `#e31a1c` |
| Blocked | `blocked`, or `blocked` after any `something:` or `something/` (`status:blocked`) | orange `#ff7f00` |
| Waiting on a person | starts with `needs:`, `needs/` or `needs-` (`needs:jacob`) | yellow `#ffff99` |
| High priority | `p0`, `p1`, or `priority` or `prio`, then `:`, `/`, `-` or `: `, then `critical`, `urgent`, `highest`, `high` or `must` | light red `#fb9a99` |
| Medium priority | `p2`, or that prefix then `medium`, `normal` or `should` | light orange `#fdbf6f` |
| Low priority | `p3`, or that prefix then `low`, `lowest`, `nice` or `could` | the grey outlined pill |

**Every other label** gets one of the Paired colours the table does not use:
`#a6cee3`, `#1f78b4`, `#b2df8a`, `#33a02c`, `#cab2d6`, `#6a3d9a` or
`#b15928`. The warm colours are kept for the table, so a red pill always
means a bug and an orange one blocked. Which one comes from a hash (32-bit
FNV-1a) of the name in lower case, so a label has the same colour in the
list, the issue view and the filter, in every project and after a restart,
whatever other labels there are. Two labels can share a colour.

**The pill.** Its text is black or white, whichever reads better on the
fill, and every colour reaches 4.5:1 with its text. The pill keeps the
shape, size and padding of the grey pill; only the colours change. A chip of
the active filter keeps its outline and its "only" or "hide", and holds the
label's pill, so a hidden label's chip still shows that it hides. The repo
name and the pull request link next to the labels are not labels and keep
their own look. A pill keeps its colours in light and dark mode. A label's
name is text from GitHub, shown as text ([[security]]).

## Decisions

- 2026-12-12 (#125): GitHub's own label colours are not used. They are set
  per repo, most are GitHub's defaults, and many do not read on the window's
  dark background. A colour is changed in one line of `labels.ts`. Ruled
  out: GitHub's colours, and choosing your own colours.

## Gotchas

- A coloured pill is outlined in its own fill (`LabelPill`), so its outline
  does not reach 3:1 against every background, as the window's other
  outlines do ([[colours-and-themes]]): `#6a3d9a` on the dark panes is about
  2.2:1, and `#ffff99` on white about 1.05:1. Its text reaches 4.5:1 on its
  fill. No test checks a fill against the window's backgrounds.
- The fill is set inline, so the check for colours written outside a
  variable, which reads `styles.css`, does not see it.

## Known debt

Nothing yet.
