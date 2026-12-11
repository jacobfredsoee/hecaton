// Lists the app's sessions every few seconds and reports only real changes.

import type { SessionInfo, SessionRunner } from './runner'

export interface SessionPollerOptions {
  intervalMs?: number
  onChange(sessions: SessionInfo[]): void
  onError?(error: unknown): void
}

export class SessionPoller {
  private timer: ReturnType<typeof setTimeout> | undefined
  private last: string | undefined
  private running = false

  constructor(
    private readonly runner: SessionRunner,
    private readonly options: SessionPollerOptions
  ) {}

  /** Starts polling, with a first poll right away. Does nothing if already started. */
  start(): void {
    if (this.running) return
    this.running = true
    void this.tick()
  }

  stop(): void {
    this.running = false
    clearTimeout(this.timer)
    this.timer = undefined
  }

  /** Lists once, and calls onChange if the list differs from the last one. */
  async poll(): Promise<void> {
    let sessions: SessionInfo[]
    try {
      sessions = await this.runner.list()
    } catch (error) {
      this.options.onError?.(error)
      return
    }
    sessions.sort((a, b) => a.id.localeCompare(b.id))
    const key = JSON.stringify(sessions)
    if (key === this.last) return
    this.last = key
    this.options.onChange(sessions)
  }

  // The next poll is planned after this one ends, so slow lists never overlap.
  private async tick(): Promise<void> {
    await this.poll()
    if (this.running) {
      this.timer = setTimeout(() => void this.tick(), this.options.intervalMs ?? 3_000)
    }
  }
}
