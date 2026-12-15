import { describe, expect, it } from 'vitest'
import { parseRequestArgs } from './request-args'

const ID = [
  '--log',
  '/data/events/app/pair-1.jsonl',
  '--agent',
  'taskmaster-1',
  '--role',
  'taskmaster',
  '--token',
  'a1b2c3d4e5f6a7b8'
]

function ok(argv: string[]) {
  const result = parseRequestArgs(argv)
  if ('error' in result) throw new Error(result.error)
  return result
}

function error(argv: string[]): string {
  const result = parseRequestArgs(argv)
  if (!('error' in result)) throw new Error('expected an error')
  return result.error
}

describe('parseRequestArgs (#208)', () => {
  it.each([
    ['start-step', 'before'],
    ['start-step', 'build'],
    ['start-step', 'review'],
    ['start-step', 'after'],
    ['skip-step', 'before'],
    // Only before can be skipped, but that is the app's to say, with its reason.
    ['skip-step', 'review']
  ])(
    'accepts %s --step %s, as a request line with the four flags of the report command',
    (request, step) => {
      expect(ok([request, '--step', step, ...ID])).toEqual({
        log: '/data/events/app/pair-1.jsonl',
        line: {
          agent: 'taskmaster-1',
          role: 'taskmaster',
          type: 'request',
          request,
          step,
          token: 'a1b2c3d4e5f6a7b8'
        }
      })
    }
  )

  it('takes the flags in any order, and --step=value', () => {
    expect(ok([...ID, '--step=before', 'skip-step']).line).toMatchObject({
      request: 'skip-step',
      step: 'before'
    })
  })

  it('says a merge is never a request', () => {
    expect(error(['merge', ...ID])).toBe('The app merges. A merge is never a request.')
    expect(error(['merge', '--step', 'after', ...ID])).toBe(
      'The app merges. A merge is never a request.'
    )
  })

  it('names the requests there are for an unknown one, or none', () => {
    expect(error(['start', '--step', 'before', ...ID])).toBe(
      'Unknown request "start". Requests: start-step, skip-step.'
    )
    expect(error(['--step', 'before', ...ID])).toBe(
      'Give a request first. Requests: start-step, skip-step.'
    )
    expect(error(['start-step', 'skip-step', '--step', 'before', ...ID])).toBe(
      'Give exactly one request, not "start-step" "skip-step".'
    )
  })

  it('needs --step, and one of the four steps', () => {
    expect(error(['start-step', ...ID])).toBe('--step is required: before, build, review or after.')
    expect(error(['start-step', '--step', 'lead', ...ID])).toBe(
      '--step must be before, build, review or after, not "lead".'
    )
    expect(error(['skip-step', '--step', 'merge', ...ID])).toBe(
      '--step must be before, build, review or after, not "merge".'
    )
    expect(error(['start-step', '--step', 'before', '--step', 'build', ...ID])).toBe(
      '--step is given twice.'
    )
  })

  it('checks the four flags as the report command does', () => {
    const without = (flag: string) => {
      const at = ID.indexOf(flag)
      return [...ID.slice(0, at), ...ID.slice(at + 2)]
    }
    for (const flag of ['--log', '--agent', '--role', '--token']) {
      expect(error(['start-step', '--step', 'before', ...without(flag)])).toBe(
        `${flag} is required.`
      )
    }
    const bad = ID.map((value) => (value === 'a1b2c3d4e5f6a7b8' ? 'bad token!' : value))
    expect(error(['start-step', '--step', 'before', ...bad])).toBe(
      '--token is not a valid token. Copy it exactly from your brief.'
    )
    const relative = ID.map((value) => (value.startsWith('/data') ? 'pair-1.jsonl' : value))
    expect(error(['start-step', '--step', 'before', ...relative])).toBe(
      '--log must be an absolute path, not "pair-1.jsonl".'
    )
  })

  it('has no flag for an issue, a model, an effort or a checkout', () => {
    for (const flag of ['--issue', '--model', '--effort', '--checkout', '--pr']) {
      expect(error(['start-step', '--step', 'build', flag, 'x', ...ID])).toBe(
        `Unknown flag ${flag}.`
      )
    }
  })
})
