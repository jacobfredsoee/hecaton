import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import type { KeepAwakeView } from '../../shared/keep-awake'
import { CommandError } from '../platform/exec'
import type { AwakeExit, AwakeProcess } from '../platform/keep-awake'
import { KeepAwakeService, savedFile, startsOnLaunch, type KeepAwakeOptions } from './service'

/** A keep-awake process that runs until it is stopped or told to end. */
class FakeAwake implements AwakeProcess {
  readonly command = 'caffeinate'
  stopped = false
  private exit: AwakeExit | null = null
  private readonly listeners: ((exit: AwakeExit) => void)[] = []

  constructor(readonly pid: number) {}

  get running(): boolean {
    return this.exit === null
  }

  stop(): void {
    this.stopped = true
    this.end({ code: null, signal: 'SIGTERM' })
  }

  /** Ends it, as if it ended by itself or was stopped. */
  end(exit: AwakeExit): void {
    if (this.exit) return
    this.exit = exit
    for (const listener of this.listeners.splice(0)) listener(exit)
  }

  onExit(listener: (exit: AwakeExit) => void): void {
    if (this.exit) listener(this.exit)
    else this.listeners.push(listener)
  }
}

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-awake-')
})
afterEach(() => dir.cleanup())

function tempFile(): string {
  return join(dir.path, 'keep-awake.json')
}

function setup(options: Partial<KeepAwakeOptions> & { file?: string } = {}) {
  const file = options.file ?? tempFile()
  const started: FakeAwake[] = []
  const views: KeepAwakeView[] = []
  const reports: string[] = []
  const control: { fail: Error | null; endAtOnce: AwakeExit | null; hold: Promise<void> | null } = {
    fail: null,
    endAtOnce: null,
    hold: null
  }
  const service = new KeepAwakeService({
    file,
    supported: true,
    computer: 'mac',
    start: async () => {
      if (control.fail) throw control.fail
      const process = new FakeAwake(1000 + started.length)
      started.push(process)
      if (control.endAtOnce) process.end(control.endAtOnce)
      // Still starting until the test lets it go.
      await control.hold
      return process
    },
    onChange: (view) => views.push(view),
    report: (message) => reports.push(message),
    ...options
  })
  const saved = (): unknown =>
    existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : 'no file'
  const running = () => started.filter((process) => process.running)
  return { service, file, started, running, views, reports, control, saved }
}

describe('startsOnLaunch', () => {
  it.each([
    [null, true, false],
    [savedFile(false), true, false],
    [savedFile(true), true, true],
    [savedFile(true), false, false],
    [null, false, false]
  ])('saved %j, supported %j: starts %j', (saved, supported, starts) => {
    expect(startsOnLaunch(saved, supported)).toBe(starts)
  })
})

describe('KeepAwakeService', () => {
  it('is off by default: nothing starts and nothing is written', async () => {
    const { service, started, saved, views } = setup()
    expect(await service.load()).toEqual({
      supported: true,
      computer: 'mac',
      on: false,
      problem: null
    })
    expect(started).toEqual([])
    expect(saved()).toBe('no file')
    expect(views).toEqual([])
  })

  it('turned on, runs one process and saves on; turned off, stops it and saves off', async () => {
    const { service, file, started, running, saved, views } = setup()
    await service.load()

    expect(await service.set(true)).toEqual({
      supported: true,
      computer: 'mac',
      on: true,
      problem: null
    })
    expect(running()).toHaveLength(1)
    expect(saved()).toEqual({ version: 1, on: true })
    expectMode(file, 0o600)
    expect(views.at(-1)).toEqual({ supported: true, computer: 'mac', on: true, problem: null })

    // On again changes nothing: still one process.
    await service.set(true)
    expect(started).toHaveLength(1)

    expect(await service.set(false)).toEqual({
      supported: true,
      computer: 'mac',
      on: false,
      problem: null
    })
    expect(started[0]?.stopped).toBe(true)
    expect(running()).toEqual([])
    expect(saved()).toEqual({ version: 1, on: false })
    // Stopped here, so it did not "end by itself".
    expect(views.at(-1)).toEqual({ supported: true, computer: 'mac', on: false, problem: null })
  })

  it('runs the changes asked for in order, however fast they come', async () => {
    const { service, running, saved } = setup()
    await Promise.all([service.set(true), service.set(false), service.set(true)])
    expect(running()).toHaveLength(1)
    expect(service.view().on).toBe(true)
    expect(saved()).toEqual({ version: 1, on: true })
  })

  it('a quit stops the process and keeps the file, so a restart turns it on again', async () => {
    const file = tempFile()
    const first = setup({ file })
    await first.service.load()
    await first.service.set(true)

    first.service.quit()
    expect(first.started[0]?.stopped).toBe(true)
    expect(first.saved()).toEqual({ version: 1, on: true })
    // Nothing starts once the app quits.
    await first.service.set(true)
    expect(first.started).toHaveLength(1)

    const second = setup({ file })
    expect(await second.service.load()).toEqual({
      supported: true,
      computer: 'mac',
      on: true,
      problem: null
    })
    expect(second.running()).toHaveLength(1)
    expect(second.views.at(-1)?.on).toBe(true)
  })

  it('stays off after a restart when it was turned off', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify(savedFile(false)))
    const { service, started } = setup({ file })
    expect((await service.load()).on).toBe(false)
    expect(started).toEqual([])
  })

  it('starts nothing where it is not supported, and keeps the file as it is', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify(savedFile(true)))
    const { service, started, saved } = setup({ file, supported: false })
    expect(await service.load()).toEqual({
      supported: false,
      computer: 'mac',
      on: false,
      problem: null
    })
    await service.set(true)
    expect(started).toEqual([])
    expect(saved()).toEqual({ version: 1, on: true })
  })

  it('turns off and saves off when the process ends by itself', async () => {
    const { service, started, saved, views } = setup()
    await service.set(true)

    started[0]?.end({ code: null, signal: 'SIGKILL' })
    expect(service.view()).toEqual({
      supported: true,
      computer: 'mac',
      on: false,
      problem: 'Turned off: caffeinate was ended by SIGKILL.'
    })
    expect(views.at(-1)).toEqual(service.view())
    await expect.poll(saved).toEqual({ version: 1, on: false })

    // Turning it on again clears what went wrong.
    expect(await service.set(true)).toEqual({
      supported: true,
      computer: 'mac',
      on: true,
      problem: null
    })
  })

  it('is off when the process ends before it is listened to', async () => {
    const { service, control, saved } = setup()
    control.endAtOnce = { code: 1, signal: null }
    expect(await service.set(true)).toEqual({
      supported: true,
      computer: 'mac',
      on: false,
      problem: 'Turned off: caffeinate ended with code 1.'
    })
    await expect.poll(saved).toEqual({ version: 1, on: false })
  })

  it('says why when it cannot start, and saves off', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify(savedFile(true)))
    const { service, control, saved, views } = setup({ file })
    control.fail = new CommandError('not-found', 'caffeinate', [], 'Command not found: caffeinate')

    const problem = 'Could not keep this Mac awake: Command not found: caffeinate'
    expect(await service.load()).toEqual({ supported: true, computer: 'mac', on: false, problem })
    expect(views.at(-1)).toEqual({ supported: true, computer: 'mac', on: false, problem })
    expect(saved()).toEqual({ version: 1, on: false })
  })

  it('calls a PC a PC when it cannot start on Windows (#461)', async () => {
    const { service, control } = setup({ computer: 'pc' })
    control.fail = new Error('the blocker failed')

    expect(await service.set(true)).toEqual({
      supported: true,
      computer: 'pc',
      on: false,
      problem: 'Could not keep this PC awake: the blocker failed'
    })
  })

  it('stops a process that starts while the app quits', async () => {
    const { service, started, saved, control } = setup()
    let release = (): void => {}
    control.hold = new Promise((resolve) => (release = resolve))
    const turningOn = service.set(true)
    await expect.poll(() => started.length).toBe(1)
    service.quit()
    release()
    expect((await turningOn).on).toBe(false)
    expect(started[0]?.stopped).toBe(true)
    expect(saved()).toBe('no file')
  })

  it('tells the window what runs even when the file cannot be saved', async () => {
    // A folder where the file should be: every save fails.
    const file = tempFile()
    mkdirSync(file)
    const { service, running, views } = setup({ file })

    await expect(service.set(true)).rejects.toThrow()
    expect(running()).toHaveLength(1)
    expect(views.at(-1)).toEqual({ supported: true, computer: 'mac', on: true, problem: null })

    await expect(service.set(false)).rejects.toThrow()
    expect(running()).toEqual([])
    expect(views.at(-1)).toEqual({ supported: true, computer: 'mac', on: false, problem: null })
  })

  it('sets an unreadable file aside, says so, and starts off', async () => {
    const file = tempFile()
    writeFileSync(file, '{ "version": 1, "on": "yes" }')
    const { service, started, reports } = setup({ file })
    expect((await service.load()).on).toBe(false)
    expect(started).toEqual([])
    expect(reports).toHaveLength(1)
    const folder = join(file, '..')
    expect(readdirSync(folder).some((name) => name.startsWith('keep-awake.json.broken-'))).toBe(
      true
    )
  })
})
