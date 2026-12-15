import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import { beforeStep } from './lead'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

function report(agent: string, type: string, rejected: string | null = null): TeamEvent {
  const role = agent.split('-')[0] ?? ''
  return {
    kind: 'agent',
    line: { time: at(), agent, role, type } as never,
    rejected: rejected as never
  }
}

function done(step: string, outcome: string): TeamEvent {
  return {
    kind: 'app',
    line: { time: at(), by: 'app', type: 'request-done', request: 'r', step, outcome } as never
  }
}

describe('beforeStep (#211)', () => {
  it('is deciding until the app has carried out a request about the before step', () => {
    clock = 0
    expect(beforeStep([])).toBe('deciding')
    expect(beforeStep([report('taskmaster-1', 'needs-you')])).toBe('deciding')
    const refused: TeamEvent = {
      kind: 'app',
      line: { time: at(), by: 'app', type: 'request-refused', request: 'r', reason: 'No.' } as never
    }
    expect(beforeStep([refused])).toBe('deciding')
    // A start of a step other than before or build settles nothing.
    expect(beforeStep([done('review', 'started')])).toBe('deciding')
  })

  it('is settled by a skip, or by a start of the build step itself', () => {
    clock = 0
    expect(beforeStep([done('before', 'skipped')])).toBe('settled')
    expect(beforeStep([done('build', 'started')])).toBe('settled')
  })

  it('is planning from a start of it, and settled by an accepted planned report after it', () => {
    clock = 0
    const start = done('before', 'started')
    expect(beforeStep([start])).toBe('planning')
    expect(beforeStep([start, report('planner-1', 'planned', 'wrong-token')])).toBe('planning')
    expect(beforeStep([start, report('planner-1', 'planned')])).toBe('settled')
    // Bringing the planner back plans too.
    expect(beforeStep([done('before', 'brought-back')])).toBe('planning')
  })

  it('reads the log in the order things happened, and stays settled', () => {
    clock = 0
    const planned = report('planner-1', 'planned')
    const start = done('before', 'started')
    // A planned report before the start does not settle it.
    expect(beforeStep([start, planned])).toBe('planning')
    clock = 0
    const skip = done('before', 'skipped')
    const later = done('before', 'started')
    expect(beforeStep([later, skip])).toBe('settled')
  })
})
