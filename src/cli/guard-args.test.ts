import { describe, expect, it } from 'vitest'
import { parsed, parseError } from '../../test/helpers/cli'
import { parseGuardArgs } from './guard-args'

const LOG = '/Users/me/Library/Application Support/Hecaton/events/app/pair-1.jsonl'

const ok = (argv: string[]) => parsed(parseGuardArgs(argv))
const error = (argv: string[]) => parseError(parseGuardArgs(argv))

describe('parseGuardArgs (#300)', () => {
  it("takes the team's log, the agent and its checkout", () => {
    expect(ok(['--log', LOG, '--agent', 'worker-1', '--checkout', '/code/c'])).toEqual({
      log: LOG,
      agent: 'worker-1',
      checkout: '/code/c'
    })
  })

  it('takes no checkout for a team with none', () => {
    expect(ok(['--log', LOG, '--agent', 'planner-1'])).toEqual({
      log: LOG,
      agent: 'planner-1',
      checkout: null
    })
  })

  it('refuses what the app would never write', () => {
    expect(error(['--agent', 'worker-1'])).toBe('--log is required.')
    expect(error(['--log', LOG])).toBe('--agent is required.')
    expect(error(['--log', 'events.jsonl', '--agent', 'worker-1'])).toBe(
      '--log must be an absolute path, not "events.jsonl".'
    )
    expect(error(['--log', LOG, '--agent', 'Worker 1'])).toBe(
      '--agent must be lower-case letters, digits and dashes, not "Worker 1".'
    )
    expect(error(['--log', LOG, '--agent', 'worker-1', '--checkout', 'c'])).toBe(
      '--checkout must be an absolute path, not "c".'
    )
    expect(error(['--log', LOG, '--agent', 'worker-1', 'extra'])).toBe(
      'Unexpected argument "extra".'
    )
    expect(error(['--log', LOG, '--agent', 'worker-1', '--token', 'x'])).toBe(
      'Unknown flag --token.'
    )
  })
})
