import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CommandError } from './exec'
import {
  caffeinateArgs,
  keepAwakeSupported,
  startAwakeProcess,
  type AwakeExit,
  type AwakeProcess
} from './keep-awake'

// Node itself stands in for caffeinate: no test keeps the machine awake.
const node = process.execPath

function exited(process: AwakeProcess): Promise<AwakeExit> {
  return new Promise((resolve) => process.onExit(resolve))
}

describe('keepAwakeSupported', () => {
  it.each([
    ['darwin', true],
    ['linux', false],
    ['win32', false]
  ] as const)('%s: %j', (platform, supported) => {
    expect(keepAwakeSupported(platform)).toBe(supported)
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
