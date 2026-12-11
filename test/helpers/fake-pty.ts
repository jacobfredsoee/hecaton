// An in-memory pseudo-terminal for unit tests.

import type { Pty, PtyExit, PtyOptions, PtySpawner } from '../../src/main/platform/pty'

export class FakePty implements Pty {
  readonly pid = 4242
  readonly written: string[] = []
  readonly sizes: [number, number][] = []
  killed = false
  private dataListeners: ((data: string) => void)[] = []
  private exitListeners: ((exit: PtyExit) => void)[] = []

  constructor(readonly options: PtyOptions) {}

  write(data: string): void {
    this.written.push(data)
  }
  resize(cols: number, rows: number): void {
    this.sizes.push([cols, rows])
  }
  kill(): void {
    this.killed = true
    this.exit({ exitCode: 0, signal: 15 })
  }
  onData(listener: (data: string) => void): void {
    this.dataListeners.push(listener)
  }
  onExit(listener: (exit: PtyExit) => void): void {
    this.exitListeners.push(listener)
  }

  /** Makes the command print. */
  print(data: string): void {
    for (const listener of this.dataListeners) listener(data)
  }
  /** Makes the command end. */
  exit(exit: PtyExit): void {
    for (const listener of this.exitListeners) listener(exit)
  }
}

/** A spawner that records every pseudo-terminal it starts. */
export function fakePtySpawner(): { spawn: PtySpawner; started: FakePty[] } {
  const started: FakePty[] = []
  return {
    started,
    spawn: async (options) => {
      const pty = new FakePty(options)
      started.push(pty)
      return pty
    }
  }
}
