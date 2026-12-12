// Lists the app's sessions every few seconds and reports only real changes.

import type { SessionInfo, SessionRunner } from './runner'

/**
 * How many listings in a row must fail before the poller reports it (#110).
 * One slow listing is not worth a message: a listing that runs while the Mac
 * sleeps is past its time limit when it wakes.
 */
export const FAILED_LISTINGS_REPORTED = 3

export interface SessionPollerOptions {
  intervalMs?: number
  /** How many listings in a row must fail before onError hears of it. */
  failuresBeforeError?: number
  onChange(sessions: SessionInfo[]): void
  /** A listing worked, whether or not the list changed. */
  onListed?(): void
  /**
   * Listing has failed failuresBeforeError times in a row, or more: called
   * with the latest error on each such failure. Also called when a listener
   * throws.
   */
  onError?(error: unknown): void
}

export class SessionPoller {
  private timer: ReturnType<typeof setTimeout> | undefined
  private last: string | undefined
  private running = false
  // Bumped by every start and stop, so a loop from before a restart ends.
  private generation = 0
  /** Listings in a row that failed. */
  private failures = 0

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
      this.failures++
      if (this.failures >= (this.options.failuresBeforeError ?? FAILED_LISTINGS_REPORTED)) {
        this.options.onError?.(error)
      }
      return
    }
    this.failures = 0
    try {
      this.options.onListed?.()
      sessions.sort((a, b) => a.id.localeCompare(b.id))
      const key = JSON.stringify(sessions)
      if (key === this.last) return
      this.last = key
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
