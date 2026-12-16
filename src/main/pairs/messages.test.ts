import { describe, expect, it } from 'vitest'
import type { AppEventLine } from '../../shared/events'
import type { TeamEvent } from '../events/log'
import {
  MESSAGE_FILE_NAME,
  messageFileName,
  messageFileText,
  nextMessageNumber,
  savedAnswer
} from './messages'

function app(type: string, fields: Record<string, unknown> = {}): TeamEvent {
  return {
    kind: 'app',
    line: { time: '2026-12-15T10:00:00.000Z', by: 'app', type, ...fields } as never
  }
}

/** The `request-done` line of a saved answer, as the app writes it. */
const saved = (number: number, to = 'worker-1') =>
  app('request-done', {
    request: `taskmaster-1 request 2026-12-15T10:00:0${number}.000Z`,
    outcome: 'answered',
    agent: to,
    fromRole: 'taskmaster',
    message: messageFileName(number, 'taskmaster-1', to),
    text: `saved ${messageFileName(number, 'taskmaster-1', to)} for ${to}.`
  })

describe('message files (#209)', () => {
  it('are named <number>-<from>-to-<to>.md, numbered from 001', () => {
    expect(messageFileName(1, 'taskmaster-1', 'worker-1')).toBe('001-taskmaster-1-to-worker-1.md')
    expect(messageFileName(42, 'taskmaster-1', 'reviewer-2')).toBe(
      '042-taskmaster-1-to-reviewer-2.md'
    )
    expect(messageFileName(1000, 'a', 'b')).toBe('1000-a-to-b.md')
    for (const name of ['001-taskmaster-1-to-worker-1.md', '1000-a-to-b.md']) {
      expect(name).toMatch(MESSAGE_FILE_NAME)
    }
  })

  it('get the next number from the answers the log says were saved, and nothing else', () => {
    expect(nextMessageNumber([])).toBe(1)
    const events = [
      app('started'),
      saved(1),
      app('request-done', { request: 'x', outcome: 'started', step: 'before', text: 'started' }),
      app('request-refused', { request: 'y', reason: 'worker-1 has no open question.' }),
      saved(2, 'reviewer-1'),
      app('handoff-delivered', { source: 'x', to: 'worker-1', message: '001-a-to-b.md' })
    ]
    expect(nextMessageNumber(events)).toBe(3)
  })

  it('hold who it is from and to, the time and the question, then the text as the agent gave it', () => {
    const text = 'The helper is `formatDate` in "src/shared/dates.ts".\n\nIt takes a `Date`.\n'
    expect(
      messageFileText({
        name: '001-taskmaster-1-to-worker-1.md',
        from: { agent: 'taskmaster-1', role: 'taskmaster' },
        to: { agent: 'worker-1', role: 'worker' },
        time: '2026-12-15T10:00:03.000Z',
        question: 'Where is the date helper?',
        text
      })
    ).toBe(
      [
        'From: taskmaster-1 (taskmaster)',
        'To: worker-1 (worker)',
        'Time: 2026-12-15T10:00:03.000Z',
        'Question: Where is the date helper?',
        '',
        '---',
        '',
        text
      ].join('\n')
    )
  })

  it('keep the question on its one line of the header', () => {
    const file = messageFileText({
      name: '001-a-to-b.md',
      from: { agent: 'a', role: 'lead' },
      to: { agent: 'b', role: 'worker' },
      time: 't',
      question: 'Two\nlines ',
      text: 'x'
    })
    expect(file.split('\n')[3]).toBe('Question: Two lines')
  })

  // #220: the lead's question for a librarian is a message file too.
  it('hold no Question line when the file is itself the question', () => {
    const text = 'Why are archived rows kept?\n'
    expect(
      messageFileText({
        name: '002-taskmaster-1-to-librarian-q1.md',
        from: { agent: 'taskmaster-1', role: 'taskmaster' },
        to: { agent: 'librarian-q1', role: 'librarian' },
        time: '2026-12-15T10:00:03.000Z',
        question: null,
        text
      })
    ).toBe(
      [
        'From: taskmaster-1 (taskmaster)',
        'To: librarian-q1 (librarian)',
        'Time: 2026-12-15T10:00:03.000Z',
        '',
        '---',
        '',
        text
      ].join('\n')
    )
  })

  it('number the questions for a librarian in the same row as the answers', () => {
    const asked = app('request-done', {
      request: 'taskmaster-1 request 2026-12-15T10:00:05.000Z',
      outcome: 'asked-librarian',
      agent: 'librarian-q1',
      fromRole: 'taskmaster',
      message: messageFileName(2, 'taskmaster-1', 'librarian-q1'),
      text: 'asked'
    })
    expect(nextMessageNumber([saved(1), asked])).toBe(3)
    // A line that names no file the app made is no file.
    const odd = app('request-done', { request: 'x', outcome: 'asked-librarian', message: '../x' })
    expect(nextMessageNumber([saved(1), odd])).toBe(2)
  })
})

describe('savedAnswer (#209)', () => {
  /** The line of an app event, as the log reader read it. */
  const lineOf = (event: TeamEvent): AppEventLine => {
    if (event.kind !== 'app') throw new Error('not an app event')
    return event.line
  }

  it('reads the answer a request-done line says was saved', () => {
    expect(savedAnswer(lineOf(saved(1)))).toEqual({
      request: 'taskmaster-1 request 2026-12-15T10:00:01.000Z',
      agent: 'worker-1',
      fromRole: 'taskmaster',
      message: '001-taskmaster-1-to-worker-1.md'
    })
  })

  it('is null for any other line, and for one whose role or file could not be typed', () => {
    const line = (fields: Record<string, unknown>): AppEventLine => ({
      ...lineOf(saved(1)),
      ...fields
    })
    expect(savedAnswer(line({ outcome: 'brought-back' }))).toBeNull()
    expect(savedAnswer(line({ fromRole: 'Task Master' }))).toBeNull()
    expect(savedAnswer(line({ message: '../x.md' }))).toBeNull()
    expect(savedAnswer(line({ message: '001-a-to-b.md\u001b[2J' }))).toBeNull()
    expect(savedAnswer(line({ agent: 3 }))).toBeNull()
    expect(savedAnswer(lineOf(app('request-refused', { request: 'x', reason: 'no' })))).toBeNull()
  })
})
