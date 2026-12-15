// Keep awake (#114, design section 16): the toggle's state for the whole app.
// On, a process from the platform module keeps the computer from going to
// sleep while it is idle; off, that process is stopped. The window sends on or
// off and draws what this sends back.
//
// The toggle is kept in keep-awake.json (docs/wiki/keep-awake.md), written
// atomically.
// The file says what the toggle shows, except across a quit: quitting ends the
// process but keeps the file, so the app turns it back on when it starts.

import { z } from 'zod'
import type { KeepAwakeView } from '../../shared/keep-awake'
import { readJsonOrSetAside, writePrivateFile } from '../platform/files'
import type { AwakeExit, AwakeProcess, AwakeStarter } from '../platform/keep-awake'

const fileSchema = z.object({ version: z.literal(1), on: z.boolean() })

/** keep-awake.json as it is saved. */
export type KeepAwakeFile = z.infer<typeof fileSchema>

/** Whether the app keeps the computer awake when it starts: only if the toggle was on, and it can. */
export function startsOnLaunch(saved: KeepAwakeFile | null, supported: boolean): boolean {
  return supported && saved?.on === true
}

/** What keep-awake.json holds for a toggle that shows `on`. */
export function savedFile(on: boolean): KeepAwakeFile {
  return { version: 1, on }
}

export interface KeepAwakeOptions {
  /** keep-awake.json. */
  file: string
  /** Whether this computer can be kept awake. When not, the toggle is hidden and nothing starts. */
  supported: boolean
  /** Starts the process that keeps it awake. */
  start: AwakeStarter
  /** Called after every change, with what the window should draw. */
  onChange(view: KeepAwakeView): void
  /** Says that the file could not be read and was set aside. */
  report?(message: string): void
}

export class KeepAwakeService {
  private process: AwakeProcess | null = null
  private problem: string | null = null
  private quitting = false
  /** Turning on and off happen one after another, in the order asked for. */
  private changes: Promise<void> = Promise.resolve()
  private writes: Promise<void> = Promise.resolve()

  constructor(private readonly options: KeepAwakeOptions) {}

  /**
   * Reads keep-awake.json and, if the toggle was on when the app quit, turns
   * it on again. Resolves once that is done. A missing file is off.
   */
  async load(): Promise<KeepAwakeView> {
    const saved = await readJsonOrSetAside(
      this.options.file,
      (value) => {
        const parsed = fileSchema.safeParse(value)
        return parsed.success ? parsed.data : null
      },
      this.options.report ?? ((message) => console.warn(message))
    )
    if (startsOnLaunch(saved, this.options.supported)) await this.queue(() => this.turnOn())
    return this.view()
  }

  view(): KeepAwakeView {
    return {
      supported: this.options.supported,
      on: this.process !== null,
      problem: this.problem
    }
  }

  /** Turns it on or off. Resolves once the process runs, or has been stopped. */
  async set(on: boolean): Promise<KeepAwakeView> {
    await this.queue(() => (on ? this.turnOn() : this.turnOff()))
    return this.view()
  }

  /**
   * The app quits: ends the process and keeps the file as it is, so the toggle
   * is back on after a restart if it was on. Nothing starts after this.
   */
  quit(): void {
    this.quitting = true
    const running = this.process
    this.process = null
    running?.stop()
  }

  private queue(change: () => Promise<void>): Promise<void> {
    const next = this.changes.then(change)
    this.changes = next.catch(() => {})
    return next
  }

  private async turnOn(): Promise<void> {
    if (this.process || this.quitting || !this.options.supported) return
    let started: AwakeProcess
    try {
      started = await this.options.start()
    } catch (error) {
      if (this.quitting) return
      const reason = error instanceof Error ? error.message : String(error)
      this.problem = `Could not keep this Mac awake: ${reason}`
      await this.saveAndEmit(false)
      return
    }
    if (this.quitting) {
      started.stop()
      return
    }
    this.process = started
    this.problem = null
    started.onExit((exit) => this.ended(started, exit))
    // It may have ended at once, before this listened: then it is off already.
    if (this.process !== started) return
    await this.saveAndEmit(true)
  }

  private async turnOff(): Promise<void> {
    const running = this.process
    this.process = null
    this.problem = null
    // Stopped here, so its exit is not taken for it ending by itself.
    running?.stop()
    await this.saveAndEmit(false)
  }

  /** The process ended. If nobody stopped it, it ended by itself: the toggle turns off. */
  private ended(process: AwakeProcess, exit: AwakeExit): void {
    if (this.process !== process || this.quitting) return
    this.process = null
    const how = exit.signal ? `was ended by ${exit.signal}` : `ended with code ${exit.code}`
    this.problem = `Turned off: ${process.command} ${how}.`
    void this.save(false).catch((error: unknown) =>
      console.error('Saving keep-awake.json failed:', error)
    )
    this.emit()
  }

  /**
   * Saves the toggle, then tells the window. The window hears even when the
   * save fails, such as on a full disk: the toggle shows whether the process
   * runs, whatever the file says. The failure still fails the change.
   */
  private async saveAndEmit(on: boolean): Promise<void> {
    try {
      await this.save(on)
    } finally {
      this.emit()
    }
  }

  private save(on: boolean): Promise<void> {
    const data = `${JSON.stringify(savedFile(on), null, 2)}\n`
    // Writes happen one after another, so the last one asked for is what stays.
    const write = this.writes.then(() => writePrivateFile(this.options.file, data))
    this.writes = write.catch(() => {})
    return write
  }

  private emit(): void {
    this.options.onChange(this.view())
  }
}
