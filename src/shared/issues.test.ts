import { describe, expect, it } from 'vitest'
import { ISSUE_GROUPS, issueRows, issueUrl, pullRequestUrl, type IssueRow } from './issues'

function row(number: number): IssueRow {
  return { key: `o/r#${number}`, number } as IssueRow
}

describe('issueRows', () => {
  it('lists every group in the list order, whatever order the groups were built in', () => {
    const groups = {
      hasOpenPr: [row(5)],
      blocked: [row(4)],
      ready: [row(3), row(33)],
      queued: [row(2)],
      running: [row(1)]
    }
    expect(issueRows(groups).map((r) => r.number)).toEqual([1, 2, 3, 33, 4, 5])
  })

  it('is empty when every group is', () => {
    const groups = { running: [], queued: [], ready: [], blocked: [], hasOpenPr: [] }
    expect(issueRows(groups)).toEqual([])
  })

  it('names the five groups in the order the list shows them', () => {
    expect(ISSUE_GROUPS).toEqual(['running', 'queued', 'ready', 'blocked', 'hasOpenPr'])
  })
})

describe('pullRequestUrl and issueUrl', () => {
  it('write the web address of a pull request and of an issue', () => {
    expect(pullRequestUrl('fredsoe-io/app', 12)).toBe('https://github.com/fredsoe-io/app/pull/12')
    expect(issueUrl('fredsoe-io/app', 7)).toBe('https://github.com/fredsoe-io/app/issues/7')
  })
})
