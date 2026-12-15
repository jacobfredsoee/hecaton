import { describe, expect, it } from 'vitest'
import type { IssueRow, LabelFilter } from '../../shared/issues'
import {
  EMPTY_LABEL_FILTER,
  filterIssues,
  labelState,
  passesLabelFilter,
  setLabelState
} from './label-filter'

function row(number: number, labels: string[], running = false): IssueRow {
  return {
    key: `o/app#${number}`,
    repo: 'o/app',
    number,
    title: `Issue ${number}`,
    labels,
    url: `https://github.com/o/app/issues/${number}`,
    pullRequest: null,
    blockers: [],
    pair: running
      ? {
          id: 'pair-1',
          status: 'running',
          error: null,
          stillOpenAfterMerge: false,
          place: null,
          waitsFor: null,
          clarify: false
        }
      : null,
    startWhenUnblocked: null,
    clarify: null
  }
}

const filter = (only: string[], hide: string[]): LabelFilter => ({ only, hide })

describe('passesLabelFilter', () => {
  it('shows every issue under an empty filter', () => {
    expect(passesLabelFilter([], EMPTY_LABEL_FILTER)).toBe(true)
    expect(passesLabelFilter(['blocked', 'priority:must'], EMPTY_LABEL_FILTER)).toBe(true)
  })

  it('with "only", shows just the issues that carry the label', () => {
    const only = filter(['priority:must'], [])
    expect(passesLabelFilter(['priority:must'], only)).toBe(true)
    expect(passesLabelFilter(['area:ui', 'priority:must'], only)).toBe(true)
    expect(passesLabelFilter(['area:ui'], only)).toBe(false)
    expect(passesLabelFilter([], only)).toBe(false)
  })

  it('with "hide", leaves out the issues that carry the label', () => {
    const hide = filter([], ['blocked'])
    expect(passesLabelFilter(['blocked'], hide)).toBe(false)
    expect(passesLabelFilter(['area:ui', 'blocked'], hide)).toBe(false)
    expect(passesLabelFilter(['area:ui'], hide)).toBe(true)
    expect(passesLabelFilter([], hide)).toBe(true)
  })

  it('with several "only" labels, needs every one of them', () => {
    const both = filter(['priority:must', 'area:ui'], [])
    expect(passesLabelFilter(['area:ui', 'priority:must'], both)).toBe(true)
    expect(passesLabelFilter(['priority:must'], both)).toBe(false)
    expect(passesLabelFilter(['area:ui'], both)).toBe(false)
  })

  it('with "only" and "hide" together, needs the one and not the other', () => {
    const mixed = filter(['priority:must'], ['blocked'])
    expect(passesLabelFilter(['priority:must'], mixed)).toBe(true)
    expect(passesLabelFilter(['priority:must', 'blocked'], mixed)).toBe(false)
    expect(passesLabelFilter(['blocked'], mixed)).toBe(false)
    expect(passesLabelFilter([], mixed)).toBe(false)
  })

  it('with a label no issue carries any more: "only" shows nothing, "hide" leaves everything', () => {
    expect(passesLabelFilter(['area:ui'], filter(['gone'], []))).toBe(false)
    expect(passesLabelFilter(['area:ui'], filter([], ['gone']))).toBe(true)
  })

  it('matches label names exactly', () => {
    expect(passesLabelFilter(['Blocked'], filter([], ['blocked']))).toBe(true)
    expect(passesLabelFilter(['priority:must '], filter(['priority:must'], []))).toBe(false)
  })
})

describe('setLabelState', () => {
  it('moves a label between off, only and hide, keeping it in one list', () => {
    let current = setLabelState(EMPTY_LABEL_FILTER, 'blocked', 'hide')
    expect(current).toEqual(filter([], ['blocked']))
    current = setLabelState(current, 'priority:must', 'only')
    expect(current).toEqual(filter(['priority:must'], ['blocked']))
    current = setLabelState(current, 'blocked', 'only')
    expect(current).toEqual(filter(['priority:must', 'blocked'], []))
    expect(labelState(current, 'blocked')).toBe('only')
    current = setLabelState(current, 'priority:must', 'off')
    expect(current).toEqual(filter(['blocked'], []))
    expect(labelState(current, 'priority:must')).toBe('off')
  })

  it('leaves the filter as it is when the label is already in that state', () => {
    const current = filter(['a'], ['b'])
    expect(setLabelState(current, 'a', 'only')).toBe(current)
    expect(setLabelState(current, 'c', 'off')).toBe(current)
  })

  it('does not change the filter it is given', () => {
    const current = filter(['a'], [])
    setLabelState(current, 'b', 'only')
    expect(current).toEqual(filter(['a'], []))
  })
})

describe('filterIssues', () => {
  const groups = {
    running: [row(1, ['blocked'], true)],
    queued: [
      {
        ...row(7, []),
        pair: {
          id: 'pair-2',
          status: 'queued' as const,
          error: null,
          stillOpenAfterMerge: false,
          place: 1,
          waitsFor: null,
          clarify: false
        }
      }
    ],
    ready: [row(2, ['priority:must']), row(3, ['area:ui']), row(4, [])],
    blocked: [row(5, ['blocked', 'priority:must'])],
    hasOpenPr: [row(6, ['area:ui', 'priority:must'])]
  }
  const keys = (rows: IssueRow[]) => rows.map((r) => r.number)

  it('leaves everything in place under an empty filter', () => {
    const view = filterIssues(groups, EMPTY_LABEL_FILTER)
    expect(keys(view.ready)).toEqual([2, 3, 4])
    expect(keys(view.blocked)).toEqual([5])
    expect(keys(view.hasOpenPr)).toEqual([6])
    expect(view.filteredOut).toBe(0)
  })

  it('narrows every group but Running and Queued, and counts what it leaves out', () => {
    const view = filterIssues(groups, filter(['priority:must'], ['blocked']))
    expect(keys(view.running)).toEqual([1])
    expect(keys(view.queued)).toEqual([7])
    expect(keys(view.ready)).toEqual([2])
    expect(keys(view.blocked)).toEqual([])
    expect(keys(view.hasOpenPr)).toEqual([6])
    expect(view.filteredOut).toBe(3)
  })

  it('keeps the issue of a running pair listed under a filter that would leave it out', () => {
    const view = filterIssues(groups, filter(['area:ui'], ['blocked']))
    expect(keys(view.running)).toEqual([1])
    expect(keys(view.ready)).toEqual([3])
    expect(view.filteredOut).toBe(3)
  })

  it('lists every label with how many issues carry it, by name, before the filter', () => {
    const view = filterIssues(groups, filter([], ['blocked']))
    expect(view.labels).toEqual([
      { name: 'area:ui', count: 2, state: 'off' },
      { name: 'blocked', count: 2, state: 'hide' },
      { name: 'priority:must', count: 3, state: 'off' }
    ])
  })

  it('counts a label once per issue', () => {
    const view = filterIssues(
      { running: [], queued: [], ready: [row(1, ['a', 'a'])], blocked: [], hasOpenPr: [] },
      EMPTY_LABEL_FILTER
    )
    expect(view.labels).toEqual([{ name: 'a', count: 1, state: 'off' }])
  })

  it('keeps a filter label no issue carries any more, with 0, so it can be removed', () => {
    const view = filterIssues(groups, filter(['gone'], ['also-gone']))
    expect(view.labels).toContainEqual({ name: 'gone', count: 0, state: 'only' })
    expect(view.labels).toContainEqual({ name: 'also-gone', count: 0, state: 'hide' })
    expect(view.filter).toEqual(filter(['gone'], ['also-gone']))
    // "Only" a label nobody carries leaves out everything but Running.
    expect(keys(view.running)).toEqual([1])
    expect(view.ready).toEqual([])
    expect(view.filteredOut).toBe(5)
  })
})
