// Reads the rate limit snapshots the status line command writes and keeps
// the usage bars up to date (design section 16). The limits belong to the
// account, so the newest snapshot from any session wins.

import { watch, type FSWatcher } from 'node:fs'
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { UsageView } from '../../shared/usage'
import { ensurePrivateDir } from '../platform/files'
import { newestSnapshot, usageView, type UsageSnapshot } from './view'

/** Snapshots older than this are deleted: a week's window has reset by then. */
const KEEP_MS = 8 * 24 * 60 * 60_000

export interface UsageServiceOptions {
  dir: string
  onChange(view: UsageView): void
  /** How often to look again, for stale and reset times too. */
  pollMs?: number
  now?: () => number
}

export class UsageService {
  private current: UsageView = usageView(null, 0)
  private timer: ReturnType<typeof setInterval> | undefined
  private watcher: FSWatcher | undefined
  private pending: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly options: UsageServiceOptions) {}

  view(): UsageView {
    return this.current
  }

  async start(): Promise<void> {
    await ensurePrivateDir(this.options.dir)
    this.timer = setInterval(() => void this.refresh(), this.options.pollMs ?? 15_000)
    try {
      // A new snapshot is shown at once; the poll above is the fallback.
      this.watcher = watch(this.options.dir, () => {
        clearTimeout(this.pending)
        this.pending = setTimeout(() => void this.refresh(), 200)
      })
    } catch {
      // Polling alone will do.
    }
    await this.refresh()
  }

  stop(): void {
    clearInterval(this.timer)
    clearTimeout(this.pending)
    this.watcher?.close()
  }

  async refresh(): Promise<void> {
    const now = (this.options.now ?? Date.now)()
    const snapshots: UsageSnapshot[] = []
    const names = await readdir(this.options.dir).catch(() => [] as string[])
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const file = join(this.options.dir, name)
      try {
        if (now - (await stat(file)).mtimeMs > KEEP_MS) {
          await rm(file, { force: true })
          continue
        }
        const snapshot = parseSnapshot(JSON.parse(await readFile(file, 'utf8')))
        if (snapshot) snapshots.push(snapshot)
      } catch {
        // A file being replaced, or not one of ours: skip it.
      }
    }
    const next = usageView(newestSnapshot(snapshots), now)
    if (JSON.stringify(next) === JSON.stringify(this.current)) return
    this.current = next
    this.options.onChange(next)
  }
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
