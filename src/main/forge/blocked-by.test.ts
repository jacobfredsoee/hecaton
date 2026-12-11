import { describe, expect, it } from 'vitest'
import { parseBlockers } from './blocked-by'

describe('parseBlockers', () => {
  it.each([
    ['one blocker', 'Blocked by #12', ['o/app#12']],
    [
      'several, with commas and "and"',
      'Blocked by #5, #7 and #9',
      ['o/app#5', 'o/app#7', 'o/app#9']
    ],
    [
      'cross-repo references',
      'Blocked by fredsoe-io/lib#3 and #4',
      ['fredsoe-io/lib#3', 'o/app#4']
    ],
    ['a list marker', '- Blocked by #2', ['o/app#2']],
    ['a numbered list marker', '1. Blocked by #2', ['o/app#2']],
    ['bold around the words', '**Blocked by** #6', ['o/app#6']],
    ['bold around the whole line', '**Blocked by #6, #8**', ['o/app#6', 'o/app#8']],
    ['a colon', 'Blocked by: #10', ['o/app#10']],
    ['mixed case', 'BLOCKED BY #1', ['o/app#1']],
    ['a list marker and bold', '* __blocked by__ owner/repo.js#11', ['owner/repo.js#11']],
    ['repeats once', 'Blocked by #3\nBlocked by #3, #4', ['o/app#3', 'o/app#4']],
    [
      'blockers on several lines',
      'Intro\n\nBlocked by #1\nMore text\nBlocked by x/y#2',
      ['o/app#1', 'x/y#2']
    ],
    ['indented', '   Blocked by #13', ['o/app#13']],
    ['Windows line endings', 'Text\r\nBlocked by #14\r\n', ['o/app#14']]
  ])('reads %s', (_label, body, expected) => {
    expect(parseBlockers(body, 'o', 'app')).toEqual(expected)
  })

  it.each([
    ['a mention mid-sentence', 'This was blocked by #12 last week.'],
    ['a line that only starts similar', 'Blockedby #3'],
    ['no references', 'Blocked by the design review'],
    ['a fenced code block', 'Example:\n```\nBlocked by #12\n```\nDone.'],
    ['a tilde fence', '~~~md\nBlocked by #1\n~~~'],
    ['an empty body', '']
  ])('ignores %s', (_label, body) => {
    expect(parseBlockers(body, 'o', 'app')).toEqual([])
  })

  it('reads lines after a closed fence', () => {
    expect(parseBlockers('```\ncode\n```\nBlocked by #2', 'o', 'app')).toEqual(['o/app#2'])
  })

  it('keeps a ``` line inside a ~~~ fence from ending it', () => {
    expect(parseBlockers('~~~\n```\nBlocked by #1\n~~~\nBlocked by #2', 'o', 'app')).toEqual([
      'o/app#2'
    ])
  })
})
