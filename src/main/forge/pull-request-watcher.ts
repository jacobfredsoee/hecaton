// Keeps the state of every running pair's pull request fresh: the pull
// request itself, its checks and its reviews, about every 20 seconds.

import type { ChecksSummary, Forge, PullRequestInfo, RepoRef, Review } from './forge'

export interface PullRequestKey {
  repo: RepoRef
  number: number
}

export interface PullRequestState {
  pullRequest: PullRequestInfo
  checks: ChecksSummary
  reviews: Review[]
}

export interface PullRequestWatcherOptions {
  forge: Forge
  intervalMs?: number
  /** Called when a watched pull request's state changed, and on its first read. */
  onChange(key: PullRequestKey, state: PullRequestState): void
  onError?(key: PullRequestKey, error: unknown): void
}

interface Watched {
  key: PullRequestKey
  state: PullRequestState | null
  last: string | null
  inFlight: Promise<void> | null
}

export class PullRequestWatcher {
  private readonly watched = new Map<string, Watched>()
  private timer: ReturnType<typeof setInterval> | undefined

  constructor(private readonly options: PullRequestWatcherOptions) {}

  /** Starts refreshing every watched pull request on the interval. */
  start(): void {
    this.timer ??= setInterval(() => {
      for (const { key } of this.watched.values()) void this.refresh(key)
    }, this.options.intervalMs ?? 20_000)
  }

  stop(): void {
    clearInterval(this.timer)
    this.timer = undefined
  }

  /** Watches a pull request, and reads it right away. */
  watch(key: PullRequestKey): Promise<void> {
    const id = keyOf(key)
    if (!this.watched.has(id))
      this.watched.set(id, { key, state: null, last: null, inFlight: null })
    return this.refresh(key)
  }

  unwatch(key: PullRequestKey): void {
    this.watched.delete(keyOf(key))
  }

  /** The last state read, or null before the first read. */
  state(key: PullRequestKey): PullRequestState | null {
    return this.watched.get(keyOf(key))?.state ?? null
  }

  /** Reads a watched pull request again. A read already running is awaited, not repeated. */
  refresh(key: PullRequestKey): Promise<void> {
    const entry = this.watched.get(keyOf(key))
    if (!entry) return Promise.resolve()
    if (entry.inFlight) return entry.inFlight
    entry.inFlight = (async () => {
      try {
        const { forge } = this.options
        const [pullRequest, checks, reviews] = await Promise.all([
          forge.getPullRequest(key.repo, key.number),
          forge.getChecks(key.repo, key.number),
          forge.listReviews(key.repo, key.number)
        ])
        const state = { pullRequest, checks, reviews }
        const serialized = JSON.stringify(state)
        // Unwatched while reading: nobody wants the answer any more.
        if (!this.watched.has(keyOf(key)) || serialized === entry.last) return
        entry.state = state
        entry.last = serialized
        this.options.onChange(key, state)
      } catch (error) {
        this.options.onError?.(key, error)
      } finally {
        entry.inFlight = null
      }
    })()
    return entry.inFlight
  }
}

function keyOf({ repo, number }: PullRequestKey): string {
  return `${repo.owner}/${repo.name}#${number}`
}
