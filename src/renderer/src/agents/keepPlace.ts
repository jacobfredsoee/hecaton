// Done keeps its place while the list changes (#170, docs/wiki/agents-pane.md):
// the rows in view stay where they are on screen, so one that finishes and
// comes in on top, or what runs above growing or shrinking, does not move them.
// Pure, so it is unit tested without a window.

/** Where the rows in view of a scrolled area were, before its list changed. */
export interface Place<Row> {
  /** How far the area was scrolled. */
  scrollTop: number
  /** Its rows in view, from the top, and how far down the window each was. */
  rows: readonly { row: Row; top: number }[]
}

/**
 * Where to scroll the area after its list changed, so the rows that were in
 * view are where they were: by how far the first of them still listed moved,
 * given how far down the window each listed row is now. Null to leave it:
 * when it was at its top, so what comes in on top shows there, when none of
 * them is still listed, or when they did not move.
 */
export function keptScrollTop<Row>(
  before: Place<Row>,
  now: { scrollTop: number; tops: ReadonlyMap<Row, number> }
): number | null {
  if (before.scrollTop <= 0) return null
  for (const { row, top } of before.rows) {
    const topNow = now.tops.get(row)
    if (topNow === undefined) continue
    return topNow === top ? null : Math.max(0, now.scrollTop + topNow - top)
  }
  return null
}
