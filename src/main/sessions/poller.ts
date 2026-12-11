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
  // Bumped by every start and stop, so a loop from before a restart ends.
  private generation = 0

  constructor(
    private readonly runner: SessionRunner,
    private readonly options: SessionPollerOptions
  ) {}

  /** Starts polling, with a first poll right away. Does nothing if already started. */
  start(): void {
    if (this.running) return
    this.running = true
    void this.tick(++this.generation)
  }

  stop(): void {
    this.running = false
    this.generation++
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
    try {
      this.options.onChange(sessions)
    } catch (error) {
      // A listener that throws must not end polling.
      this.options.onError?.(error)
    }
  }

  // The next poll is planned after this one ends, so slow lists never overlap.
  private async tick(generation: number): Promise<void> {
    await this.poll()
    if (this.running && generation === this.generation) {
      this.timer = setTimeout(() => void this.tick(generation), this.options.intervalMs ?? 3_000)
    }
  }
}
