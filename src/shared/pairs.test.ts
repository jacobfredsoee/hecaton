import { describe, expect, it } from 'vitest'
import { issueRef } from './issues'
import {
  isActive,
  joinAnd,
  joinOr,
  placeInLine,
  startsAfter,
  statusRuns,
  waitsForText,
  type PairStatus
} from './pairs'

describe('placeInLine (#100)', () => {
  it.each([
    [1, '1st in line'],
    [2, '2nd in line'],
    [3, '3rd in line'],
    [4, '4th in line'],
    [11, '11th in line'],
    [12, '12th in line'],
    [13, '13th in line'],
    [21, '21st in line'],
    [22, '22nd in line'],
    [101, '101st in line'],
    [111, '111th in line']
  ])('says %i as %s', (place, text) => {
    expect(placeInLine(place)).toBe(text)
  })
})

describe('naming blockers (#117)', () => {
  it('names an issue by number in the same repo, and in full in another', () => {
    expect(issueRef('o/app#111', 'o/app#113')).toBe('#111')
    expect(issueRef('o/lib#7', 'o/app#113')).toBe('o/lib#7')
    expect(issueRef('o/app-two#7', 'o/app#113')).toBe('o/app-two#7')
  })

  it('joins names into a sentence', () => {
    expect(joinAnd([])).toBe('')
    expect(joinAnd(['#1'])).toBe('#1')
    expect(joinAnd(['#1', '#2'])).toBe('#1 and #2')
    expect(joinAnd(['#1', '#2', '#3'])).toBe('#1, #2 and #3')
  })

  it('joins words into a sentence with "or"', () => {
    expect(joinOr([])).toBe('')
    expect(joinOr(['a'])).toBe('a')
    expect(joinOr(['a', 'b'])).toBe('a or b')
    expect(joinOr(['a', 'b', 'c'])).toBe('a, b or c')
  })

  it('says what Start when unblocked did, and what a waiting pair waits for', () => {
    expect(startsAfter('o/app#113', ['o/app#111', 'o/app#103'])).toBe(
      '#113 starts after #111 and #103 are closed.'
    )
    expect(startsAfter('o/app#114', ['o/app#113'])).toBe('#114 starts after #113 is closed.')
    expect(waitsForText('o/app#113', ['o/app#111', 'o/app#103'])).toBe('waits for #111, #103')
    expect(waitsForText('o/app#113', ['o/lib#7'])).toBe('waits for o/lib#7')
  })
})

describe('isActive (#397)', () => {
  it.each<[PairStatus, boolean]>([
    ['starting', true],
    ['running', true],
    ['queued', false],
    ['failed', false],
    ['stopped', false],
    ['merged', false],
    ['done', false]
  ])('%s: %s', (status, active) => {
    expect(isActive({ status })).toBe(active)
  })
})

describe('statusRuns (#470)', () => {
  it.each<[PairStatus, boolean]>([
    ['starting', true],
    ['running', true],
    ['merged', true],
    ['queued', false],
    ['failed', false],
    ['stopped', false],
    ['done', false]
  ])('%s: %s', (status, runs) => {
    expect(statusRuns(status)).toBe(runs)
  })
})
