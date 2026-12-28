import { basename } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CommandError } from './exec'
import {
  caffeinateArgs,
  keepAwakeComputer,
  keepAwakeStarter,
  keepAwakeSupported,
  startAwakeProcess,
  type AwakeExit,
  type AwakeProcess,
  type PowerSaveBlocker
} from './keep-awake'

// Node itself stands in for caffeinate, and a fake for the power save blocker:
// no test keeps the machine awake.
const node = process.execPath

afterEach(() => {
  vi.unstubAllEnvs()
})

function exited(process: AwakeProcess): Promise<AwakeExit> {
  return new Promise((resolve) => process.onExit(resolve))
}

/** Stands in for Electron's power save blocker: it notes what it is asked. */
function fakeBlocker(): PowerSaveBlocker & { calls: string[] } {
  const calls: string[] = []
  let next = 7
  return {
    calls,
    start(type) {
      calls.push(`start ${type}`)
      return next++
    },
    stop(id) {
      calls.push(`stop ${id}`)
    }
  }
}

describe('keepAwakeSupported', () => {
  it.each([
    ['darwin', true],
    ['linux', false],
    ['win32', true]
  ] as const)('%s: %j', (platform, supported) => {
    expect(keepAwakeSupported(platform)).toBe(supported)
  })
})

describe('keepAwakeComputer (#461)', () => {
  it.each([
    ['darwin', 'mac'],
    ['win32', 'pc'],
    // Only a test run on Linux keeps it awake, against the fake caffeinate.
    ['linux', 'mac']
  ] as const)('%s: %j', (platform, computer) => {
    expect(keepAwakeComputer(platform)).toBe(computer)
  })
})

describe('keepAwakeStarter', () => {
  it('on Windows, turned on, starts a power save blocker that lets the display sleep, and turned off, stops it (#461)', async () => {
    const blocker = fakeBlocker()
    const running = await keepAwakeStarter('win32', blocker)()
    expect(blocker.calls).toEqual(['start prevent-app-suspension'])
    // The app's own process holds it, so it ends with the app.
    expect(running.pid).toBe(process.pid)

    const exit = exited(running)
    running.stop()
    expect(blocker.calls).toEqual(['start prevent-app-suspension', 'stop 7'])
    expect(await exit).toEqual({ code: 0, signal: null })
    // Once it has ended, a listener hears it at once, and stopping it again does nothing.
    expect(await exited(running)).toEqual({ code: 0, signal: null })
    running.stop()
    expect(blocker.calls).toHaveLength(2)

    // On again is a blocker of its own.
    const again = await keepAwakeStarter('win32', blocker)()
    again.stop()
    expect(blocker.calls.slice(2)).toEqual(['start prevent-app-suspension', 'stop 8'])
  })

  it('on Windows, rejects with why when the blocker cannot start (#461)', async () => {
    const blocker: PowerSaveBlocker = {
      start: () => {
        throw new Error('the blocker failed')
      },
      stop: () => {}
    }
    await expect(keepAwakeStarter('win32', blocker)()).rejects.toThrow('the blocker failed')
  })

  it('on macOS, starts caffeinate and leaves the power save blocker alone', async () => {
    // No caffeinate on the PATH, so nothing is kept awake: it is looked for, and not found.
    vi.stubEnv('PATH', '')
    const blocker = fakeBlocker()
    const start = keepAwakeStarter('darwin', blocker)()
    await expect(start).rejects.toMatchObject({ kind: 'not-found', command: 'caffeinate' })
    expect(blocker.calls).toEqual([])
  })
})

describe('caffeinateArgs', () => {
  it('keeps the Mac from idle sleep until the app process ends', () => {
    expect(caffeinateArgs(4321)).toEqual(['-i', '-w', '4321'])
  })
})

describe('startAwakeProcess', () => {
  it('resolves once the process runs, and stops it', async () => {
    const running = await startAwakeProcess(
      node,
      ['-e', 'setInterval(() => {}, 1000)'],
      process.env
    )
    expect(running.pid).toBeGreaterThan(0)
    expect(running.command).toBe(basename(node))
    const exit = exited(running)
    running.stop()
    expect(await exit).toEqual({ code: null, signal: 'SIGTERM' })
    // Once it has ended, a listener hears it at once.
    expect(await exited(running)).toEqual({ code: null, signal: 'SIGTERM' })
  })

  it('reports a process that ends by itself', async () => {
    const running = await startAwakeProcess(node, ['-e', 'process.exit(3)'], process.env)
    expect(await exited(running)).toEqual({ code: 3, signal: null })
  })

  it('rejects when the command does not exist', async () => {
    const start = startAwakeProcess('/nonexistent/caffeinate', ['-i'], process.env)
    await expect(start).rejects.toBeInstanceOf(CommandError)
    await expect(start).rejects.toMatchObject({ kind: 'not-found' })
  })
})
