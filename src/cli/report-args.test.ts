import { posix, win32, type PlatformPath } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsed, parseError } from '../../test/helpers/cli'
import { checkIdentity, parseReportArgs } from './report-args'

const ID = [
  '--log',
  '/data/events/app/pair-1.jsonl',
  '--agent',
  'worker-1',
  '--role',
  'worker',
  '--token',
  'a1b2c3d4e5f6a7b8'
]

const ok = (argv: string[]) => parsed(parseReportArgs(argv))
const error = (argv: string[]) => parseError(parseReportArgs(argv))

describe('parseReportArgs: every event type', () => {
  it.each([
    ['implementing', []],
    ['checks', []],
    ['pr-opened', ['--pr', '12', '--sha', 'abc1234']],
    ['addressing-feedback', []],
    ['pr-updated', ['--pr', '12', '--sha', 'abc1234def5678abc1234def5678abc1234def56']],
    ['reviewing', []],
    ['verdict', ['--verdict', 'request-changes', '--sha', 'abc1234']],
    ['signed-off', ['--pr', '12']],
    // #205: the planner's, with no flags.
    ['planning', []],
    ['planned', []],
    // #217: the librarian's, with no flags.
    ['filing', []],
    ['nothing-to-file', []],
    ['waiting', []],
    ['needs-you', ['--question', 'Should archived rows be included?']],
    ['failed', ['--reason', 'The tests need a simulator that is not installed.']]
  ])('accepts %s with the flags it needs', (type, flags) => {
    const { line } = ok([type, ...flags, ...ID])
    expect(line).toMatchObject({
      type,
      agent: 'worker-1',
      role: 'worker',
      token: 'a1b2c3d4e5f6a7b8'
    })
  })

  it.each([
    ['pr-opened', ['--sha', 'abc1234'], 'pr-opened needs --pr.'],
    ['pr-opened', ['--pr', '12'], 'pr-opened needs --sha.'],
    ['pr-updated', ['--pr', '12'], 'pr-updated needs --sha.'],
    ['verdict', ['--sha', 'abc1234'], 'verdict needs --verdict.'],
    ['verdict', ['--verdict', 'approve'], 'verdict needs --sha.'],
    ['signed-off', [], 'signed-off needs --pr.'],
    ['needs-you', [], 'needs-you needs --question.'],
    ['failed', [], 'failed needs --reason.']
  ])('refuses %s without a flag it needs', (type, flags, message) => {
    expect(error([type, ...flags, ...ID])).toBe(message)
  })

  it.each([
    ['implementing', ['--pr', '3'], 'implementing does not take --pr.'],
    ['waiting', ['--question', 'Hi?'], 'waiting does not take --question.'],
    ['signed-off', ['--pr', '12', '--sha', 'abc1234'], 'signed-off does not take --sha.'],
    ['planning', ['--question', 'Hi?'], 'planning does not take --question.'],
    ['planned', ['--pr', '3'], 'planned does not take --pr.'],
    ['filing', ['--pr', '12'], 'filing does not take --pr.'],
    ['nothing-to-file', ['--sha', 'abc1234'], 'nothing-to-file does not take --sha.'],
    ['nothing-to-file', ['--reason', 'All filed.'], 'nothing-to-file does not take --reason.'],
    [
      'verdict',
      ['--verdict', 'approve', '--sha', 'abc1234', '--reason', 'x'],
      'verdict does not take --reason.'
    ]
  ])('refuses %s with a flag it does not take', (type, flags, message) => {
    expect(error([type, ...flags, ...ID])).toBe(message)
  })

  it('reads the fields with their types', () => {
    expect(ok(['pr-opened', '--pr', '12', '--sha', 'abc1234', ...ID]).line).toMatchObject({
      pr: 12,
      sha: 'abc1234'
    })
    expect(ok(['verdict', '--verdict=approve', '--sha=abc1234', ...ID]).line).toMatchObject({
      verdict: 'approve'
    })
    expect(ok(['signed-off', '--pr', '12', ...ID]).line).toEqual({
      agent: 'worker-1',
      role: 'worker',
      type: 'signed-off',
      pr: 12,
      token: 'a1b2c3d4e5f6a7b8'
    })
  })
})

describe('parseReportArgs: values', () => {
  it.each([
    [
      ['pr-opened', '--pr', '0', '--sha', 'abc1234'],
      '--pr must be a pull request number, not "0".'
    ],
    [
      ['pr-opened', '--pr', '12a', '--sha', 'abc1234'],
      '--pr must be a pull request number, not "12a".'
    ],
    [
      ['pr-opened', '--pr', '1', '--sha', 'XYZ1234'],
      '--sha must be a commit hash (7 to 40 hex characters), not "XYZ1234".'
    ],
    [
      ['pr-opened', '--pr', '1', '--sha', 'abc12'],
      '--sha must be a commit hash (7 to 40 hex characters), not "abc12".'
    ],
    [
      ['verdict', '--verdict', 'lgtm', '--sha', 'abc1234'],
      '--verdict must be approve or request-changes, not "lgtm".'
    ],
    [['needs-you', '--question', 'Line one\nline two'], '--question must be a single line.'],
    [['needs-you', '--question', '   '], '--question must not be empty.'],
    [['failed', '--reason', 'x'.repeat(301)], '--reason must be at most 300 characters, not 301.']
  ])('refuses %j', (argv, message) => {
    expect(error([...argv, ...ID])).toBe(message)
  })

  it('accepts a question of exactly 300 characters, trimmed', () => {
    expect(ok(['needs-you', '--question', ` ${'q'.repeat(298)} `, ...ID]).line.question).toBe(
      'q'.repeat(298)
    )
  })

  it('accepts any role name, not only worker and reviewer', () => {
    const argv = [
      'implementing',
      '--log',
      '/x/team.jsonl',
      '--agent',
      'lib-1',
      '--role',
      'librarian',
      '--token',
      'a1b2c3d4e5f6a7b8'
    ]
    expect(ok(argv).line).toMatchObject({ role: 'librarian', agent: 'lib-1' })
  })
})

describe('parseReportArgs: the command line itself', () => {
  it.each([
    [[...ID], 'Give an event type first.'],
    [['implementing', 'extra', ...ID], 'Give exactly one event type'],
    [['celebrating', ...ID], 'Unknown event type "celebrating".'],
    [['implementing', '--force', 'yes', ...ID], 'Unknown flag --force.'],
    [['implementing', ...ID, '--agent', 'again'], '--agent is given twice.'],
    [['implementing', '--log'], '--log needs a value.'],
    [
      ['implementing', '--agent', 'w', '--role', 'worker', '--token', 'a1b2c3d4e5f6a7b8'],
      '--log is required.'
    ],
    [
      [
        'implementing',
        '--log',
        'relative.jsonl',
        '--agent',
        'w',
        '--role',
        'worker',
        '--token',
        'a1b2c3d4e5f6a7b8'
      ],
      '--log must be an absolute path'
    ],
    [
      [
        'implementing',
        '--log',
        '/x.jsonl',
        '--agent',
        'Worker One',
        '--role',
        'worker',
        '--token',
        'a1b2c3d4e5f6a7b8'
      ],
      '--agent must be lower-case'
    ],
    [
      [
        'implementing',
        '--log',
        '/x.jsonl',
        '--agent',
        'w',
        '--role',
        'Worker',
        '--token',
        'a1b2c3d4e5f6a7b8'
      ],
      '--role must be lower-case'
    ],
    [
      ['implementing', '--log', '/x.jsonl', '--agent', 'w', '--role', 'worker', '--token', 'short'],
      '--token is not a valid token'
    ]
  ])('refuses %j', (argv, message) => {
    expect(error(argv)).toContain(message)
  })

  it('takes the type anywhere among the flags', () => {
    expect(ok([...ID, 'checks']).line.type).toBe('checks')
  })
})

describe('checkIdentity: a full --log on each system (#563)', () => {
  // The report and request commands both read their four flags with it.
  const WINDOWS_LOG = 'C:\\Users\\you\\AppData\\Roaming\\Hecaton\\events\\app\\pair-1.jsonl'
  const identity = (log: string, paths: PlatformPath) =>
    checkIdentity(
      new Map([
        ['log', log],
        ['agent', 'worker-1'],
        ['role', 'worker'],
        ['token', 'a1b2c3d4e5f6a7b8']
      ]),
      paths
    )

  it('takes a log that starts with a drive on Windows, with either separator', () => {
    for (const log of [WINDOWS_LOG, 'C:/Users/you/pair-1.jsonl', 'd:\\data\\pair-1.jsonl']) {
      expect(identity(log, win32)).toEqual({
        log,
        agent: 'worker-1',
        role: 'worker',
        token: 'a1b2c3d4e5f6a7b8'
      })
    }
  })

  it("refuses a relative log on Windows, also one from a drive's current folder", () => {
    for (const log of ['pair-1.jsonl', 'C:pair-1.jsonl', '.\\pair-1.jsonl']) {
      expect(parseError(identity(log, win32))).toBe(`--log must be an absolute path, not "${log}".`)
    }
  })

  it('takes a log from / and refuses any other on macOS and Linux, as before', () => {
    expect(parsed(identity('/data/events/app/pair-1.jsonl', posix)).log).toBe(
      '/data/events/app/pair-1.jsonl'
    )
    for (const log of ['pair-1.jsonl', WINDOWS_LOG]) {
      expect(parseError(identity(log, posix))).toBe(`--log must be an absolute path, not "${log}".`)
    }
  })
})
