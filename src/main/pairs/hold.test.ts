import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { mergeHold } from './hold'

let clock = 0
function report(agent: string, type: string, rejected: string | null = null): TeamEvent {
  clock += 1
  const role = agent.split('-')[0] ?? ''
  return {
    kind: 'agent',
    line: { time: new Date(clock * 1000).toISOString(), agent, role, type, pr: 12 } as never,
    rejected: rejected as never
  }
}

const agent = (id: string, step: Step | null) => ({ id, role: id.split('-')[0] ?? '', step })
// Made-up names: the hold reads the step, never the role's name.
const team = [agent('otter-1', 'build'), agent('owl-1', 'review'), agent('heron-1', 'after')]
const WAITING = { role: 'heron', reason: 'Waiting for the heron.' }

describe('mergeHold (#217)', () => {
  it('holds the merge from the start in a team with an agent at after', () => {
    expect(mergeHold(team, [])).toEqual(WAITING)
    expect(mergeHold(team, [report('otter-1', 'pr-opened'), report('heron-1', 'filing')])).toEqual(
      WAITING
    )
  })

  it('lets go once that agent has reported its push, or that it found nothing to file', () => {
    expect(mergeHold(team, [report('heron-1', 'pr-updated')])).toBeNull()
    expect(mergeHold(team, [report('heron-1', 'nothing-to-file')])).toBeNull()
  })

  it('keeps holding while it needs you or failed, or on a push by another agent', () => {
    for (const type of ['needs-you', 'failed', 'addressing-feedback']) {
      expect(mergeHold(team, [report('heron-1', type)])).toEqual(WAITING)
    }
    expect(mergeHold(team, [report('otter-1', 'pr-updated')])).toEqual(WAITING)
  })

  it('reads accepted reports only', () => {
    expect(mergeHold(team, [report('heron-1', 'nothing-to-file', 'wrong-token')])).toEqual(WAITING)
  })

  it('holds nothing in a team with no agent at after', () => {
    expect(mergeHold(team.slice(0, 2), [])).toBeNull()
    expect(mergeHold([agent('librarian-1', null)], [])).toBeNull()
  })
})
