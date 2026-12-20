// Parts of the issue list's rows, built for the tests that need them.

import type { IssueRow } from '../../src/shared/issues'

/** The row's view of a running pair, with only the fields a test is about overridden. */
export function rowPair(
  fields: Partial<NonNullable<IssueRow['pair']>> = {}
): NonNullable<IssueRow['pair']> {
  return {
    id: 'pair-1',
    status: 'running',
    error: null,
    stillOpenAfterMerge: false,
    place: null,
    waitsFor: null,
    clarify: false,
    autoQueued: false,
    ...fields
  }
}
