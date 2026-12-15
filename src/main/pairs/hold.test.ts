import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { mergeHold, owedRedo } from './hold'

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

/** A hand-off the app delivered, with what its event records of a conflict (#218). */
function delivered(to: string, conflict?: string): TeamEvent {
  clock += 1
  const time = new Date(clock * 1000).toISOString()
  const line = { time, by: 'app', type: 'handoff-delivered', source: 'app conflict 12 abc', to }
  return { kind: 'app', line: (conflict ? { ...line, conflict } : line) as never }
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

describe('mergeHold after a conflict in code and in docs (#218)', () => {
  /** The agent at after has pushed: the hold of its first round is over. */
  const filed = () => [report('otter-1', 'pr-opened'), report('heron-1', 'pr-updated')]

  it('holds the merge again from that hand-off until the agent at after reports again', () => {
    const events = [...filed(), delivered('otter-1', 'both')]
    expect(mergeHold(team, events)).toEqual(WAITING)
    // The worker's push does not end it: the redo is still to come.
    events.push(report('otter-1', 'pr-updated'))
    expect(mergeHold(team, events)).toEqual(WAITING)
    expect(mergeHold(team, [...events, report('heron-1', 'pr-updated')])).toBeNull()
    expect(mergeHold(team, [...events, report('heron-1', 'nothing-to-file')])).toBeNull()
  })

  it('does not hold for a conflict only in code or only in docs, or a hand-off from before #218', () => {
    for (const conflict of ['code', 'docs', undefined]) {
      expect(mergeHold(team, [...filed(), delivered('otter-1', conflict)])).toBeNull()
    }
  })

  it('holds again for a second conflict in both after the first was redone', () => {
    const events = [...filed(), delivered('otter-1', 'both'), report('heron-1', 'pr-updated')]
    expect(mergeHold(team, events)).toBeNull()
    expect(mergeHold(team, [...events, delivered('otter-1', 'both')])).toEqual(WAITING)
  })

  it('counts only accepted reports of the agents at after', () => {
    const events = [...filed(), delivered('otter-1', 'both')]
    expect(mergeHold(team, [...events, report('heron-1', 'pr-updated', 'wrong-token')])).toEqual(
      WAITING
    )
    expect(mergeHold(team, [...events, report('owl-1', 'nothing-to-file')])).toEqual(WAITING)
  })

  it('names the hand-off that owes the redo, who it went to, and whether that agent has pushed since', () => {
    const events = [...filed(), delivered('otter-1', 'both')]
    expect(owedRedo(team, events)).toEqual({
      source: 'app conflict 12 abc',
      to: 'otter-1',
      pushed: false
    })
    events.push(report('owl-1', 'verdict'), report('otter-1', 'pr-updated'))
    expect(owedRedo(team, events)).toMatchObject({ to: 'otter-1', pushed: true })
    expect(owedRedo(team, filed())).toBeNull()
  })

  it('reads the log in its order, whatever the times say', () => {
    // A report stamped earlier than the hand-off, by a clock behind the app's, still comes after it.
    const late = report('heron-1', 'pr-updated')
    clock += 10
    const both = delivered('otter-1', 'both')
    expect(mergeHold(team, [...filed(), both, late])).toBeNull()
    expect(mergeHold(team, [...filed(), late, both])).toEqual(WAITING)
  })
})
