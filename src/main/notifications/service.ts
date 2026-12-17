// Turns what needs you into notifications and badges (docs/wiki/notifications.md):
// a system notification once per occurrence, never once per poll, and a count
// on the Dock icon that falls as items are resolved.

import type { NeedItem, NeedsView } from '../../shared/notifications'
import { newNeeds } from './needs'

/** The system side: notifications and the Dock badge. Tests pass a recorder. */
export interface Notifier {
  show(item: NeedItem, onClick: () => void): void
  setBadgeCount(count: number): void
}

export interface NeedsServiceOptions {
  /** What needs you now, across all projects. */
  collect(): NeedItem[]
  notifier: Notifier
  /** The open items changed: the window updates its badges. */
  onChange(view: NeedsView): void
  /** A notification was clicked: show the app on that item. */
  onOpen(item: NeedItem): void
}

export class NeedsService {
  private items: NeedItem[] = []
  private badge: number | null = null

  constructor(private readonly options: NeedsServiceOptions) {}

  view(): NeedsView {
    return { items: this.items }
  }

  /** Looks again at what needs you, notifies about what is new, and updates the badges. */
  update(): void {
    const current = this.options.collect()
    for (const item of newNeeds(this.items, current)) {
      this.options.notifier.show(item, () => this.options.onOpen(item))
    }
    const changed = JSON.stringify(current) !== JSON.stringify(this.items)
    this.items = current
    if (this.badge !== current.length) {
      this.badge = current.length
      this.options.notifier.setBadgeCount(current.length)
    }
    if (changed) this.options.onChange(this.view())
  }
}
