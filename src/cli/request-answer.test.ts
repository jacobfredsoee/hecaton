import { describe, expect, it } from 'vitest'
import { findAnswer, waitForAnswer } from './request-answer'

const SOURCE = 'taskmaster-1 request 2026-12-15T10:00:00.000Z'

function line(fields: Record<string, unknown>): string {
  return JSON.stringify({ time: '2026-12-15T10:00:01.000Z', by: 'app', ...fields })
}

describe('findAnswer (#208)', () => {
  it('reads the answer that names the request, done or refused', () => {
    const done = line({
      type: 'request-done',
      request: SOURCE,
      step: 'before',
      outcome: 'started',
      text: 'started the before step.'
    })
    expect(findAnswer(done, SOURCE)).toEqual({
      done: true,
      text: 'Done: started the before step.'
    })
    const refused = line({
      type: 'request-refused',
      request: SOURCE,
      reason: 'This project has no role on at the before step.'
    })
    expect(findAnswer(refused, SOURCE)).toEqual({
      done: false,
      text: 'Refused: This project has no role on at the before step.'
    })
  })

  it("skips other requests' answers, agents' lines, other app lines and a line still being written", () => {
    const text = [
      line({
        type: 'request-refused',
        request: 'worker-1 request 2026-12-15T10:00:00.000Z',
        reason: 'No.'
      }),
      JSON.stringify({
        time: 't',
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: SOURCE
      }),
      line({ type: 'handoff-delivered', source: SOURCE, to: 'planner-1' }),
      '{"time":"2026-12-15T10:00:02.000Z","by":"app","type":"request-'
    ].join('\n')
    expect(findAnswer(text, SOURCE)).toBeNull()
  })
})

describe('waitForAnswer (#208)', () => {
  it('looks until the answer is there', async () => {
    let clock = 0
    const reads = [
      '',
      '',
      line({ type: 'request-done', request: SOURCE, text: 'skipped the before step.' })
    ]
    const answer = await waitForAnswer(() => reads.shift() ?? '', SOURCE, {
      waitMs: 15_000,
      pollMs: 250,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms
      }
    })
    expect(answer).toEqual({ done: true, text: 'Done: skipped the before step.' })
    expect(clock).toBe(500)
  })

  it('gives up with no answer once the wait is over', async () => {
    let clock = 0
    let reads = 0
    const answer = await waitForAnswer(
      () => {
        reads++
        return ''
      },
      SOURCE,
      { waitMs: 1000, pollMs: 250, now: () => clock, sleep: async (ms) => void (clock += ms) }
    )
    expect(answer).toBeNull()
    expect(clock).toBe(1000)
    expect(reads).toBe(5)
  })
})
