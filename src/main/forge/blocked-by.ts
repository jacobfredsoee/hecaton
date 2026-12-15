// "Blocked by" lines in issue bodies: docs/wiki/blocked-by.md. Pure, so the
// rules are unit tested on their own.

import { issueKey, type IssueKey } from '../../shared/issues'

// A line that starts with "Blocked by", in any letter case, optionally after a
// list marker or inside bold: `Blocked by #12`, `- **Blocked by:** a/b#3`.
const BLOCKED_BY_LINE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?(?:\*\*|__)?\s*blocked by(?![A-Za-z0-9])(.*)$/i
const REFERENCE = /(?:\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+))?#(\d+)\b/g
const FENCE = /^\s*(```|~~~)/

/**
 * The issues an issue body says it is blocked by, as issue keys, in order and
 * without repeats. `#12` means the issue's own repo. Lines inside fenced code
 * blocks are ignored, and so is "blocked by" in the middle of a sentence.
 */
export function parseBlockers(body: string, owner: string, repo: string): IssueKey[] {
  const keys: IssueKey[] = []
  let fence: string | null = null
  for (const line of body.split(/\r?\n/)) {
    const marker = FENCE.exec(line)?.[1]
    if (marker) {
      if (fence === null) fence = marker
      else if (marker === fence) fence = null
      continue
    }
    if (fence !== null) continue
    const rest = BLOCKED_BY_LINE.exec(line)?.[1]
    if (rest === undefined) continue
    for (const match of rest.matchAll(REFERENCE)) {
      const key = issueKey(match[1] ?? owner, match[2] ?? repo, Number(match[3]))
      if (!keys.includes(key)) keys.push(key)
    }
  }
  return keys
}
