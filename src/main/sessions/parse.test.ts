import { describe, expect, it } from 'vitest'
import {
  logsText,
  parseAgentsJson,
  parseCopiedFrom,
  parseFailure,
  parseNotTrusted,
  parseStartOutput
} from './parse'

// What Claude Code 2.1.332 printed in the hand check (see docs/wiki/claude-code-sessions.md).
const FIRST_START = `Starting background service…
backgrounded · 1bc2dc82 · hecaton-probe-brief
  claude agents             list sessions
  claude attach 1bc2dc82    open in this terminal
  claude logs 1bc2dc82      show recent output
  claude stop 1bc2dc82      stop this session
`

describe('parseStartOutput', () => {
  it('finds the id and name among the other lines', () => {
    expect(parseStartOutput(FIRST_START)).toEqual({ id: '1bc2dc82', name: 'hecaton-probe-brief' })
  })

  it('reads a later start, which prints no service line, and ignores colour codes', () => {
    const output = '\x1b[2mbackgrounded\x1b[0m · a6f46cab · hecaton-memini-app-12-worker\n'
    expect(parseStartOutput(output)).toEqual({
      id: 'a6f46cab',
      name: 'hecaton-memini-app-12-worker'
    })
  })

  it('reads the name without the note a start without a prompt adds', () => {
    const output =
      'backgrounded · 3da89382 · hecaton-probe-noprompt (idle — send a prompt to start)\n'
    expect(parseStartOutput(output)).toEqual({ id: '3da89382', name: 'hecaton-probe-noprompt' })
  })

  it.each(['', 'Error: something else', 'backgrounded · XYZ · name'])(
    'finds nothing in %j',
    (output) => {
      expect(parseStartOutput(output)).toBeNull()
    }
  )
})

describe('parseNotTrusted', () => {
  it('reads the folder from the refusal', () => {
    const output =
      'Workspace not trusted. Run `claude` in /Users/me/code/new repo once and accept the trust prompt, then retry.'
    expect(parseNotTrusted(output)).toBe('/Users/me/code/new repo')
  })

  it('returns null for other output', () => {
    expect(parseNotTrusted('Error: rate limited')).toBeNull()
  })
})

describe('parseAgentsJson', () => {
  const base = {
    pid: 29722,
    cwd: '/Users/me/code/app',
    kind: 'background',
    startedAt: 1797008517337,
    sessionId: '1bc2dc82-a693-44a8-b8d7-791ec7f648ad',
    name: 'hecaton-app-app-3-worker'
  }

  it('reads the three verified states, an unknown one, and skips interactive sessions', () => {
    const output = JSON.stringify([
      { ...base, id: '00000001', status: 'busy', state: 'working' },
      { ...base, id: '00000002', status: 'idle', state: 'done' },
      {
        ...base,
        id: '00000003',
        status: 'waiting',
        state: 'blocked',
        waitingFor: 'permission prompt'
      },
      { ...base, id: '00000004', status: 'hibernating', state: { phase: 2 }, extra: 'field' },
      { pid: 1, cwd: '/x', kind: 'interactive', name: 'mine', status: 'idle', sessionId: 's' }
    ])
    const sessions = parseAgentsJson(output)
    expect(
      sessions.map(({ id, status, state, waitingFor }) => [id, status, state, waitingFor])
    ).toEqual([
      ['00000001', 'busy', 'working', null],
      ['00000002', 'idle', 'done', null],
      ['00000003', 'waiting', 'blocked', 'permission prompt'],
      // Unknown values are kept as they are, never dropped.
      ['00000004', 'hibernating', '{"phase":2}', null]
    ])
    expect(sessions[0]).toEqual({
      id: '00000001',
      name: 'hecaton-app-app-3-worker',
      kind: 'background',
      status: 'busy',
      state: 'working',
      waitingFor: null,
      failure: null,
      cwd: '/Users/me/code/app',
      sessionId: '1bc2dc82-a693-44a8-b8d7-791ec7f648ad',
      startedAt: 1797008517337,
      pid: 29722
    })
  })

  it('reads a stopped session, which has no status', () => {
    const [session] = parseAgentsJson(JSON.stringify([{ ...base, id: '0000000a', state: 'done' }]))
    expect(session).toMatchObject({ status: null, state: 'done' })
  })

  it('reads a failed session, which has no status and no reason in the listing (#574)', () => {
    // As Claude Code 2.1.352 listed one in the hand check of #574.
    const [session] = parseAgentsJson(
      JSON.stringify([
        {
          id: 'c929ff19',
          cwd: '/Users/me/code/app',
          kind: 'background',
          startedAt: 1798577818513,
          sessionId: 'c929ff19-fb73-423c-beb2-8248c0a56508',
          name: 'hecaton-probe-failed',
          state: 'failed'
        }
      ])
    )
    // Its reason is in its job state, which the runner reads.
    expect(session).toMatchObject({ status: null, state: 'failed', failure: null })
  })

  it('accepts a start time written as a date', () => {
    const [session] = parseAgentsJson(
      JSON.stringify([{ ...base, id: '0000000b', startedAt: '2026-12-11T17:01:57.337Z' }])
    )
    expect(session?.startedAt).toBe(Date.parse('2026-12-11T17:01:57.337Z'))
  })

  it('refuses output that is not a JSON array', () => {
    expect(() => parseAgentsJson('{"sessions":[]}')).toThrow('did not print a JSON array')
    expect(() => parseAgentsJson('not json')).toThrow()
  })
})

describe('parseCopiedFrom (#573)', () => {
  // Parts of the job state of a copy that had no message yet, as Claude Code
  // 2.1.352 wrote it in the hand check of #573, and of a chat started with no
  // prompt.
  const COPY = `{
    "state": "working",
    "detail": "(idle \\u2014 send a prompt to start)",
    "respawnFlags": ["--name", "hecaton-probe-573", "--effort", "low", "--model", "opus"],
    "sessionId": "4fb12b55-c3bd-4a14-92ea-c70e25124db7",
    "resumeSessionId": "4fb12b55-c3bd-4a14-92ea-c70e25124db7",
    "backend": "daemon",
    "copiedFromSessionId": "874de933-81ce-40f2-81c3-e06e6937a1a2"
  }`
  const NEW_CHAT = `{
    "state": "done",
    "sessionId": "1f40f57d-ba1e-483e-a695-cec090c05595",
    "resumeSessionId": "1f40f57d-ba1e-483e-a695-cec090c05595"
  }`

  it('reads the session a copy came from, and none for a session that is no copy', () => {
    expect(parseCopiedFrom(COPY)).toBe('874de933-81ce-40f2-81c3-e06e6937a1a2')
    expect(parseCopiedFrom(NEW_CHAT)).toBeNull()
    expect(parseCopiedFrom('{"copiedFromSessionId":null}')).toBeNull()
  })

  it('throws for a job state it does not understand', () => {
    expect(() => parseCopiedFrom('')).toThrow()
    expect(() => parseCopiedFrom('[]')).toThrow('The job state is not a JSON object')
    expect(() => parseCopiedFrom('{"copiedFromSessionId":{"id":"x"}}')).toThrow(
      `The job state's copiedFromSessionId is not text: {"id":"x"}`
    )
  })
})

describe('parseFailure (#574)', () => {
  // What Claude Code 2.1.352 wrote to ~/.claude/jobs/<id>/state.json for the
  // failed session in the hand check of #574, cut short.
  const failed = {
    state: 'failed',
    detail: 'source session c929ff19-fb73-423c-beb2-8248c0a56508 not found',
    tempo: 'idle',
    template: 'bg',
    name: 'hecaton-probe-failed',
    sessionId: 'c929ff19-fb73-423c-beb2-8248c0a56508',
    daemonShort: 'c929ff19'
  }

  it("reads Claude Code's reason from a failed session's job state", () => {
    expect(parseFailure(JSON.stringify(failed))).toBe(
      'source session c929ff19-fb73-423c-beb2-8248c0a56508 not found'
    )
  })

  it('reads no reason from a job state that does not say it failed', () => {
    // A session that has not failed yet keeps a note of its own there.
    const waiting = { ...failed, state: 'working', detail: '(idle — send a prompt to start)' }
    expect(parseFailure(JSON.stringify(waiting))).toBeNull()
  })

  it.each([
    ['not JSON', 'not json'],
    ['a JSON array', '[]'],
    ['no detail', JSON.stringify({ state: 'failed' })],
    ['an empty detail', JSON.stringify({ state: 'failed', detail: '  ' })],
    ['a detail that is not text', JSON.stringify({ state: 'failed', detail: { code: 2 } })]
  ])('reads no reason from %s', (_what, text) => {
    expect(parseFailure(text)).toBeNull()
  })
})

describe('logsText (#305)', () => {
  it('takes the escape codes out of what claude logs prints, and keeps the text', () => {
    const output =
      '\x1b[?2004h\x1b[1m> \x1b[0mRun the checks\r\n' +
      '\x1b]0;claude\x07\x1b[38;2;215;119;87m⏺\x1b[39m All passed.\r\n' +
      '\x1b(B\x1b=\x1b]8;;https://example.com\x1b\\link\x1b]8;;\x1b\\ done\n'
    expect(logsText(output)).toBe('> Run the checks\n⏺ All passed.\nlink done\n')
  })

  it('starts a new line at a carriage return, and drops other control characters', () => {
    expect(logsText('one\rtwo\x07\x00\tthree\n')).toBe('one\ntwo\tthree\n')
  })

  it('keeps plain text as it is', () => {
    expect(logsText('Nothing to strip.\n')).toBe('Nothing to strip.\n')
    expect(logsText('')).toBe('')
  })
})
