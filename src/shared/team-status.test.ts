import { describe, expect, it } from 'vitest'
import {
  ago,
  formatTeamStatus,
  oneLine,
  parseTeamStatus,
  STATUS_OLD_MS,
  type TeamStatus
} from './team-status'

/** A time today, in the local time zone the command prints in. */
function at(hours: number, minutes: number, seconds: number): number {
  return new Date(2026, 11, 14, hours, minutes, seconds).getTime()
}
const iso = (ms: number): string => new Date(ms).toISOString()
const WRITTEN = at(10, 32, 5)

/** The team of the layout in #210: in review, with a pull request and its four gates. */
function inReview(): TeamStatus {
  return {
    version: 2,
    writtenAt: WRITTEN,
    issue: { key: 'fredsoe-io/app#12', title: 'Mirror figure' },
    team: { id: 'pair-7', status: 'running', standing: 'in review', round: { current: 1, max: 3 } },
    agents: [
      { id: 'worker-1', role: 'worker', step: 'build', state: 'waiting for reviewer' },
      { id: 'reviewer-1', role: 'reviewer', step: 'review', state: 'working' }
    ],
    questions: [],
    attention: null,
    stuck: null,
    pullRequest: {
      number: 571,
      url: 'https://github.com/fredsoe-io/app/pull/571',
      checks: 'running',
      conflicts: 'none'
    },
    gates: [
      {
        name: 'approved',
        label: 'Approved',
        open: true,
        reason: 'reviewer-1 approved abc1234.'
      },
      { name: 'checks', label: 'Checks', open: false, reason: '2 checks are still running.' },
      { name: 'blockers', label: 'Blockers', open: true, reason: 'No open blockers.' },
      {
        name: 'main-healthy',
        label: 'Main healthy',
        open: true,
        reason: 'The latest run on main passed.'
      }
    ],
    hold: null,
    events: [
      { time: iso(at(10, 1, 12)), agent: null, text: 'Team started' },
      { time: iso(at(10, 1, 40)), agent: 'worker-1', text: 'started working' },
      { time: iso(at(10, 14, 3)), agent: 'worker-1', text: 'opened PR #571' },
      { time: iso(at(10, 15, 0)), agent: 'reviewer-1', text: 'started reviewing' }
    ]
  }
}

/** A team just started: no pull request, no gates. */
function implementing(): TeamStatus {
  return {
    ...inReview(),
    team: {
      id: 'pair-7',
      status: 'running',
      standing: 'implementing',
      round: { current: 1, max: 3 }
    },
    agents: [
      { id: 'worker-1', role: 'worker', step: 'build', state: 'working' },
      { id: 'reviewer-1', role: 'reviewer', step: 'review', state: 'not started' }
    ],
    pullRequest: null,
    gates: null,
    events: [{ time: iso(at(10, 1, 12)), agent: null, text: 'Team started' }]
  }
}

const print = (status: TeamStatus, now = WRITTEN + 4_000, all = false): string =>
  formatTeamStatus(status, { now, all })

describe('formatTeamStatus (#210)', () => {
  it('prints a team with a pull request in the layout of the issue', () => {
    expect(print(inReview())).toBe(
      [
        'Issue fredsoe-io/app#12: Mirror figure',
        'Team pair-7: running. In review, round 1 of 3.',
        'As of 2026-12-14 10:32:05, 4 seconds ago.',
        '',
        'Agents',
        '  worker-1    worker    build   waiting for reviewer',
        '  reviewer-1  reviewer  review  working',
        '',
        'Open questions: none',
        'Needs you: nothing',
        '',
        'Pull request',
        '  #571 https://github.com/fredsoe-io/app/pull/571',
        '  Checks: running. Conflicts: none.',
        '',
        'Gates',
        '  open    Approved: reviewer-1 approved abc1234.',
        '  closed  Checks: 2 checks are still running.',
        '  open    Blockers: No open blockers.',
        '  open    Main healthy: The latest run on main passed.',
        '',
        'Events (all 4, oldest first)',
        '  10:01:12  app         Team started',
        '  10:01:40  worker-1    started working',
        '  10:14:03  worker-1    opened PR #571',
        '  10:15:00  reviewer-1  started reviewing',
        ''
      ].join('\n')
    )
  })

  it('prints the short forms for a team without a pull request', () => {
    const text = print(implementing())
    expect(text).toContain('Team pair-7: running. Implementing, round 1 of 3.\n')
    expect(text).toContain('  reviewer-1  reviewer  review  not started\n')
    expect(text).toContain('\nPull request: none yet\n\nGates: not read yet\n\n')
    expect(text).toContain('Events (all 1, oldest first)\n  10:01:12  app  Team started\n')
    expect(print({ ...implementing(), events: [] })).toMatch(/\nEvents: none yet\n$/)
  })

  it('lists every open question with the agent that asked it and where it stands (#213)', () => {
    const text = print({
      ...inReview(),
      questions: [
        { agent: 'worker-1', text: 'Include archived rows?', state: 'with the taskmaster' },
        { agent: 'reviewer-1', text: 'Squash or not?', state: 'passed to you' }
      ]
    })
    expect(text).toContain(
      [
        '',
        'Open questions',
        '  worker-1 asks (with the taskmaster): Include archived rows?',
        '  reviewer-1 asks (passed to you): Squash or not?',
        'Needs you: nothing',
        ''
      ].join('\n')
    )
  })

  it('says what needs you: what the reconciler found, and a stuck team since when', () => {
    const attention = 'Could not start the review: no brief. Trying again in a minute.'
    expect(print({ ...inReview(), attention })).toContain(`\nNeeds you: ${attention}\n`)
    expect(
      print({
        ...inReview(),
        stuck: { label: 'Checks', reason: 'A check failed.', since: at(10, 20, 0) }
      })
    ).toContain(
      '\nNeeds you: Stuck: nobody has acted on it since 10:20:00. Checks: A check failed.\n'
    )
  })

  it('prints only the gates in the file: a gate the project switched off is not there', () => {
    // Checks off (#197): the conflicts stand in for the checks, which are not read.
    const text = print({
      ...inReview(),
      pullRequest: { ...inReview().pullRequest!, checks: null },
      gates: [
        { name: 'approved', label: 'Approved', open: true, reason: 'Approved.' },
        { name: 'conflicts', label: 'Conflicts', open: true, reason: 'No conflicts with main.' }
      ]
    })
    expect(text).toContain(
      '\nPull request\n  #571 https://github.com/fredsoe-io/app/pull/571\n  Conflicts: none.\n'
    )
    expect(text).toContain(
      '\nGates\n  open    Approved: Approved.\n  open    Conflicts: No conflicts with main.\n\n'
    )
    expect(text).not.toContain('Checks')
  })

  it('prints the after step that holds the merge as a closed gate (#217)', () => {
    const text = print({
      ...inReview(),
      hold: { label: 'After step', reason: 'Waiting for the librarian.' }
    })
    expect(text).toContain(
      '  open    Main healthy: The latest run on main passed.\n  closed  After step: Waiting for the librarian.\n'
    )
  })

  it('prints the latest 40 of many events, and every event with --all', () => {
    const events = Array.from({ length: 52 }, (_, index) => ({
      time: iso(at(10, 0, 0) + index * 1000),
      agent: 'worker-1',
      text: `event ${index + 1}`
    }))
    const latest = print({ ...inReview(), events })
    expect(latest).toContain(
      '\nEvents (the latest 40 of 52, oldest first)\n  10:00:12  worker-1  event 13\n'
    )
    expect(latest).toMatch(/ {2}10:00:51 {2}worker-1 {2}event 52\n$/)
    expect(latest).not.toContain('event 12\n')

    const all = print({ ...inReview(), events }, WRITTEN, true)
    expect(all).toContain('\nEvents (all 52, oldest first)\n  10:00:00  worker-1  event 1\n')
    expect(all.match(/ event \d+\n/g)).toHaveLength(52)
  })

  it('says a running team is old once its file is more than two minutes old', () => {
    const OLD = 'This is old. The app may not be running.'
    expect(print(inReview(), WRITTEN + STATUS_OLD_MS)).not.toContain(OLD)
    expect(print(inReview(), WRITTEN + STATUS_OLD_MS + 1000)).toContain(
      'As of 2026-12-14 10:32:05, 2 minutes ago.\nThis is old. The app may not be running.\n\n'
    )
    // A team that has ended keeps its last file: its age says nothing of the app.
    const stopped = { ...inReview().team, status: 'stopped' as const }
    expect(print({ ...inReview(), team: stopped }, WRITTEN + 3_600_000)).not.toContain(OLD)
  })

  it('says a team that ended with its status alone, when that is where it stands', () => {
    const done = { id: 'pair-7', status: 'done' as const, standing: 'done', round: null }
    expect(print({ ...inReview(), team: done })).toContain('\nTeam pair-7: done.\n')
    const stopped = { ...inReview().team, status: 'stopped' as const }
    expect(print({ ...inReview(), team: stopped })).toContain(
      '\nTeam pair-7: stopped. In review, round 1 of 3.\n'
    )
  })

  it('prints a title, a question and an event from outside as one line, with no control characters', () => {
    const text = print({
      ...inReview(),
      issue: { key: 'fredsoe-io/app#12', title: 'Mirror\nfigure\u001b[2J; rm -rf ~' },
      questions: [{ agent: 'worker-1', text: 'Line one\r\nline two three', state: 'with you' }],
      events: [{ time: 'not a time', agent: 'worker-1', text: 'asks: a\nb' }]
    })
    expect(text).toContain('Issue fredsoe-io/app#12: Mirror figure [2J; rm -rf ~\n')
    expect(text).toContain('  worker-1 asks (with you): Line one line two three\n')
    expect(text).toContain('  --:--:--  worker-1  asks: a b\n')
    expect(text).not.toContain('\u001b')
  })
})

describe('ago', () => {
  it.each([
    [-5_000, 'just now'],
    [0, 'just now'],
    [999, 'just now'],
    [1_000, '1 second ago'],
    [4_000, '4 seconds ago'],
    [61_000, '1 minute ago'],
    [125_000, '2 minutes ago'],
    [3 * 3_600_000, '3 hours ago'],
    [47 * 3_600_000, '47 hours ago'],
    [3 * 86_400_000, '3 days ago']
  ])('says %i ms as %j', (ms, words) => {
    expect(ago(ms)).toBe(words)
  })
})

describe('oneLine', () => {
  it('makes line breaks and control characters spaces, and trims', () => {
    expect(oneLine('  a\nb\r\n\tc\u0007d e  ')).toBe('a b c d e')
  })
})

describe('parseTeamStatus (#210)', () => {
  it('reads what the app writes', () => {
    const status = inReview()
    expect(parseTeamStatus(JSON.parse(JSON.stringify(status)))).toEqual(status)
    expect(parseTeamStatus(JSON.parse(JSON.stringify(implementing())))).toEqual(implementing())
    const asked = {
      ...inReview(),
      questions: [{ agent: 'worker-1', text: 'Include archived rows?', state: 'with you' }]
    }
    expect(parseTeamStatus(JSON.parse(JSON.stringify(asked)))).toEqual(asked)
  })

  it('refuses another version, a missing or wrong field, and what is not a status at all', () => {
    // Version 1 had one question, not the list (#213).
    const older: Partial<TeamStatus> & Record<string, unknown> = {
      ...inReview(),
      version: 1 as never,
      question: null
    }
    delete older.questions
    expect(parseTeamStatus(older)).toBeNull()
    expect(parseTeamStatus({ ...inReview(), version: 3 })).toBeNull()
    expect(
      parseTeamStatus({ ...inReview(), questions: [{ agent: 'worker-1', text: 'Why?' }] })
    ).toBeNull()
    const noEvents: Partial<TeamStatus> = inReview()
    delete noEvents.events
    expect(parseTeamStatus(noEvents)).toBeNull()
    expect(
      parseTeamStatus({ ...inReview(), team: { ...inReview().team, status: 'odd' } })
    ).toBeNull()
    expect(
      parseTeamStatus({
        ...inReview(),
        gates: [{ name: 'speed', label: 'Speed', open: true, reason: '' }]
      })
    ).toBeNull()
    expect(parseTeamStatus({ ...inReview(), agents: [{ id: 'worker-1' }] })).toBeNull()
    expect(parseTeamStatus({ name: 'Queue release test' })).toBeNull()
    expect(parseTeamStatus([])).toBeNull()
    expect(parseTeamStatus(null)).toBeNull()
  })
})
