// Reads the rate limit snapshots the status line command writes and keeps
// the usage bars up to date (docs/wiki/usage-bar.md). The limits belong to the
// account, so the newest snapshot from any session wins.

import { readdir, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { UsageView } from '../../shared/usage'
import { ensurePrivateDir } from '../platform/files'
import { watchFolder } from '../platform/watch'
import { newestSnapshot, usageView, usedUpUntil, type UsageSnapshot } from './view'

/** Snapshots older than this are deleted: a week's window has reset by then. */
const KEEP_MS = 8 * 24 * 60 * 60_000

export interface UsageServiceOptions {
  dir: string
  onChange(view: UsageView): void
  /** The model or effort some session runs changed (#39, #103). */
  onModels?(): void
  /** How often to look again, for stale and reset times too. */
  pollMs?: number
  now?: () => number
}

export class UsageService {
  private current: UsageView = usageView(null, 0)
  /** The newest snapshot with figures, as last read. */
  private newest: UsageSnapshot | null = null
  /** The model each session is running, by its session id (a UUID), from its newest snapshot. */
  private models = new Map<string, RunningModel>()
  /** The effort each session is running at, by its session id, from its newest snapshot (#103). */
  private efforts = new Map<string, string>()
  private stopWatching: (() => void) | undefined

  constructor(private readonly options: UsageServiceOptions) {}

  view(): UsageView {
    return this.current
  }

  /**
   * While a window of the subscription is used up, when it resets, in
   * milliseconds; else null (#518).
   */
  usedUpUntil(): number | null {
    return usedUpUntil(this.newest, (this.options.now ?? Date.now)())
  }

  /** The model a session is really running, by its session id, or null before its first answer. */
  runningModel(sessionId: string): RunningModel | null {
    return this.models.get(sessionId) ?? null
  }

  /** The effort a session is really running at, such as `high`, or null when its status line has not said. */
  runningEffort(sessionId: string): string | null {
    return this.efforts.get(sessionId) ?? null
  }

  async start(): Promise<void> {
    await ensurePrivateDir(this.options.dir)
    // A new snapshot is shown at once; the poll is the fallback.
    this.stopWatching = watchFolder(this.options.dir, () => void this.refresh(), {
      debounceMs: 200,
      pollMs: this.options.pollMs ?? 15_000
    })
    await this.refresh()
  }

  stop(): void {
    this.stopWatching?.()
  }

  async refresh(): Promise<void> {
    const now = (this.options.now ?? Date.now)()
    const snapshots: UsageSnapshot[] = []
    const models = new Map<string, RunningModel>()
    const efforts = new Map<string, string>()
    const names = await readdir(this.options.dir).catch(() => [] as string[])
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const file = join(this.options.dir, name)
      try {
        if (now - (await stat(file)).mtimeMs > KEEP_MS) {
          await rm(file, { force: true })
          continue
        }
        const data: unknown = JSON.parse(await readFile(file, 'utf8'))
        const snapshot = parseSnapshot(data)
        if (snapshot) snapshots.push(snapshot)
        const sessionId = name.slice(0, -'.json'.length)
        const model = parseModel(data)
        if (model) models.set(sessionId, model)
        const effort = parseEffort(data)
        if (effort) efforts.set(sessionId, effort)
      } catch {
        // A file being replaced, or not one of ours: skip it.
      }
    }
    const modelsChanged =
      JSON.stringify([...models]) !== JSON.stringify([...this.models]) ||
      JSON.stringify([...efforts]) !== JSON.stringify([...this.efforts])
    this.models = models
    this.efforts = efforts
    if (modelsChanged) this.options.onModels?.()
    this.newest = newestSnapshot(snapshots)
    const next = usageView(this.newest, now)
    if (JSON.stringify(next) === JSON.stringify(this.current)) return
    this.current = next
    this.options.onChange(next)
  }
}

/** The model a session runs, as its status line reported it. */
export interface RunningModel {
  id: string
  displayName: string
}

function parseModel(value: unknown): RunningModel | null {
  const model = (value as { model?: { id?: unknown; displayName?: unknown } } | null)?.model
  return typeof model?.id === 'string' && typeof model.displayName === 'string'
    ? { id: model.id, displayName: model.displayName }
    : null
}

function parseEffort(value: unknown): string | null {
  const effort = (value as { effort?: unknown } | null)?.effort
  return typeof effort === 'string' && /^[a-z]{1,20}$/.test(effort) ? effort : null
}

function parseSnapshot(value: unknown): UsageSnapshot | null {
  const data = value as Partial<UsageSnapshot> | null
  if (typeof data?.capturedAt !== 'number') return null
  const window = (part: unknown) => {
    const w = part as { usedPercentage?: unknown; resetsAt?: unknown } | null
    return typeof w?.usedPercentage === 'number' && typeof w.resetsAt === 'number'
      ? { usedPercentage: w.usedPercentage, resetsAt: w.resetsAt }
      : null
  }
  return {
    capturedAt: data.capturedAt,
    fiveHour: window(data.fiveHour),
    sevenDay: window(data.sevenDay)
  }
}
