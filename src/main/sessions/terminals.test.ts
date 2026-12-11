import { describe, expect, it, vi } from 'vitest'
import { fakePtySpawner } from '../../../test/helpers/fake-pty'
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
    expect(manager.openIds).toEqual([first, second])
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
        [a, 'hello'],
        [b, 'other']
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
    expect(events.data).toHaveBeenCalledWith(id, 'last words')
    expect(events.exit).toHaveBeenCalledWith(id, 2, null)
    expect(events.data.mock.invocationCallOrder[0]).toBeLessThan(
      events.exit.mock.invocationCallOrder[0] ?? 0
    )
    expect(manager.openIds).toEqual([])
    expect(() => manager.write(id, 'x')).toThrow(UnknownTerminalError)
  })

  it('refuses an unknown id', () => {
    const { manager } = setup()
    expect(() => manager.write('terminal-9', 'x')).toThrow('No open terminal terminal-9')
    expect(() => manager.resize('terminal-9', 1, 1)).toThrow(UnknownTerminalError)
    expect(() => manager.close('terminal-9')).toThrow(UnknownTerminalError)
  })

  it('kills every terminal on closeAll', async () => {
    const { manager, started } = setup()
    await manager.open(OPTIONS)
    await manager.open(OPTIONS)
    manager.closeAll()
    expect(started.every((pty) => pty.killed)).toBe(true)
  })

  it('opens no terminal once every terminal was closed, as the app quits', async () => {
    const pty = fakePtySpawner()
    const manager = new TerminalManager(pty.spawn, { data: () => {}, exit: () => {} })
    await manager.open({ command: 'sh', args: [], cwd: '/', cols: 80, rows: 24 })
    manager.closeAll()
    await expect(
      manager.open({ command: 'sh', args: [], cwd: '/', cols: 80, rows: 24 })
    ).rejects.toThrow('The app is quitting, so no terminal is opened.')
    expect(pty.started).toHaveLength(1)
  })
})
