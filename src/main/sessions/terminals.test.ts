import { describe, expect, it, vi } from 'vitest'
import { FakePty, fakePtySpawner } from '../../../test/helpers/fake-pty'
import { TerminalManager, UnknownTerminalError } from './terminals'

const OPTIONS = { command: 'claude', args: ['attach', 'abc'], cwd: '/tmp', cols: 80, rows: 24 }

function setup() {
  const { spawn, started } = fakePtySpawner()
  const events = { data: vi.fn(), exit: vi.fn() }
  const manager = new TerminalManager(spawn, events)
  return { manager, started, events }
}

describe('TerminalManager', () => {
  it('opens terminals with distinct ids and the given options', async () => {
    const { manager, started } = setup()
    const first = await manager.open(OPTIONS)
    const second = await manager.open({ ...OPTIONS, command: 'gh' })
    expect(first).not.toBe(second)
    expect(started.map((pty) => pty.options.command)).toEqual(['claude', 'gh'])
  })

  it('writes to, resizes and closes the right terminal', async () => {
    const { manager, started } = setup()
    const first = await manager.open(OPTIONS)
    const second = await manager.open(OPTIONS)
    manager.write(second, 'hello\r')
    manager.resize(second, 120, 40)
    manager.close(first)
    expect(started[1]?.written).toEqual(['hello\r'])
    expect(started[1]?.sizes).toEqual([[120, 40]])
    expect(started[0]?.written).toEqual([])
    expect(started[0]?.killed).toBe(true)
  })

  it('gathers output for a few milliseconds and sends it as one message per terminal', async () => {
    vi.useFakeTimers()
    try {
      const { manager, started, events } = setup()
      const a = await manager.open(OPTIONS)
      const b = await manager.open(OPTIONS)
      started[0]?.print('he')
      started[0]?.print('llo')
      started[1]?.print('other')
      expect(events.data).not.toHaveBeenCalled()
      vi.advanceTimersByTime(10)
      expect(events.data.mock.calls).toEqual([
        [a, 'hello', 0],
        [b, 'other', 0]
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends pending output before the exit, then forgets the terminal', async () => {
    const { manager, started, events } = setup()
    const id = await manager.open(OPTIONS)
    started[0]?.print('last words')
    started[0]?.exit({ exitCode: 2, signal: null })
    expect(events.data).toHaveBeenCalledWith(id, 'last words', 0)
    expect(events.exit).toHaveBeenCalledWith(id, 2, null)
    expect(events.data.mock.invocationCallOrder[0]).toBeLessThan(
      events.exit.mock.invocationCallOrder[0] ?? 0
    )
    expect(() => manager.write(id, 'x')).toThrow(UnknownTerminalError)
  })

  it('sends each piece with where it starts in everything the terminal printed (#118)', async () => {
    vi.useFakeTimers()
    try {
      const { manager, started, events } = setup()
      const id = await manager.open(OPTIONS)
      started[0]?.print('Attached to chat\r\n')
      vi.advanceTimersByTime(10)
      started[0]?.print('> ')
      vi.advanceTimersByTime(10)
      expect(events.data.mock.calls).toEqual([
        [id, 'Attached to chat\r\n', 0],
        [id, '> ', 18]
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it('replays what it sent so far, with the size the program was last given (#118)', async () => {
    vi.useFakeTimers()
    try {
      const { manager, started, events } = setup()
      const id = await manager.open(OPTIONS)
      expect(manager.replay(id)).toEqual({ data: '', end: 0, answered: 0, cols: 80, rows: 24 })
      started[0]?.print('Attached to chat\r\n')
      vi.advanceTimersByTime(10)
      manager.resize(id, 132, 40)
      // Not sent yet: it comes after the replay, as output from its end on.
      started[0]?.print('> ')
      expect(manager.replay(id)).toEqual({
        data: 'Attached to chat\r\n',
        end: 18,
        answered: 18,
        cols: 132,
        rows: 40
      })
      vi.advanceTimersByTime(10)
      expect(events.data).toHaveBeenLastCalledWith(id, '> ', 18)
    } finally {
      vi.useRealTimers()
    }
  })

  it("counts output as answered while the window's page has an xterm for it (#127)", async () => {
    vi.useFakeTimers()
    try {
      const { manager, started } = setup()
      const id = await manager.open(OPTIONS)
      // Attached before the window loaded: its first xterm answers the query.
      started[0]?.print('Attached\r\n\x1b[c')
      vi.advanceTimersByTime(10)
      expect(manager.replay(id)).toMatchObject({ end: 13, answered: 0 })
      started[0]?.print('heard: hi\r\n')
      vi.advanceTimersByTime(10)

      // A reload: the old page's xterm had everything so far, and nothing after.
      manager.pageLoading()
      started[0]?.print('\x1b[c')
      vi.advanceTimersByTime(10)
      expect(manager.replay(id)).toMatchObject({ end: 27, answered: 24 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('refuses an unknown id', () => {
    const { manager } = setup()
    expect(() => manager.write('terminal-9', 'x')).toThrow('No open terminal terminal-9')
    expect(() => manager.resize('terminal-9', 1, 1)).toThrow(UnknownTerminalError)
    expect(() => manager.close('terminal-9')).toThrow(UnknownTerminalError)
    expect(() => manager.replay('terminal-9')).toThrow(UnknownTerminalError)
  })

  it('kills every terminal on closeAll', async () => {
    const { manager, started } = setup()
    await manager.open(OPTIONS)
    await manager.open(OPTIONS)
    await manager.closeAll()
    expect(started.every((pty) => pty.killed)).toBe(true)
  })

  it('resolves closeAll once every program has ended, one still opening included (#582)', async () => {
    const slow = new FakePty(OPTIONS)
    slow.kill = () => {
      slow.killed = true
    }
    const opening = new FakePty(OPTIONS)
    let opened: (pty: FakePty) => void = () => {}
    const spawns = [
      Promise.resolve(slow),
      new Promise<FakePty>((resolve) => {
        opened = resolve
      })
    ]
    const exits: string[] = []
    const manager = new TerminalManager(async () => (await spawns.shift()) as FakePty, {
      data: () => {},
      exit: (id) => void exits.push(id)
    })
    expect(manager.busy).toBe(false)
    await manager.open(OPTIONS)
    const second = manager.open(OPTIONS)
    expect(manager.busy).toBe(true)

    let closed = false
    const closing = manager.closeAll().then(() => {
      closed = true
    })
    opened(opening)
    await expect(second).rejects.toThrow('The app is quitting, so no terminal is opened.')
    expect(opening.killed).toBe(true)
    await new Promise((resolve) => setImmediate(resolve))
    expect(closed).toBe(false)

    slow.exit({ exitCode: 0, signal: null })
    await closing
    expect(manager.busy).toBe(false)
    // Nobody is told: the app is quitting.
    expect(exits).toEqual([])
  })

  it('opens no terminal once every terminal was closed, as the app quits', async () => {
    const pty = fakePtySpawner()
    const manager = new TerminalManager(pty.spawn, { data: () => {}, exit: () => {} })
    await manager.open({ command: 'sh', args: [], cwd: '/', cols: 80, rows: 24 })
    void manager.closeAll()
    await expect(
      manager.open({ command: 'sh', args: [], cwd: '/', cols: 80, rows: 24 })
    ).rejects.toThrow('The app is quitting, so no terminal is opened.')
    expect(pty.started).toHaveLength(1)
  })
})
