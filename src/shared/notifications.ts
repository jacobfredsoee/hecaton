// What needs you: docs/wiki/notifications.md.

export type NeedKind =
  | 'needs-you'
  | 'permission-prompt'
  | 'round-limit'
  | 'checks-limit'
  | 'stuck'
  | 'ready-to-merge'
  | 'main-failed'
  | 'failed'
  | 'session-gone'
  | 'session-stopped'
  | 'session-busy'
  | 'review-token-missing'
  | 'lead-silent'
  | 'did-not-continue'

/** One thing that needs you, open until it is resolved. */
export interface NeedItem {
  /** The same while the item stays open. An item that resolves and comes back is a new occurrence. */
  key: string
  projectId: string
  kind: NeedKind
  /** The session whose terminal to show, when there is one. */
  sessionId: string | null
  title: string
  body: string
}

/** Everything that needs you, across all projects. */
export interface NeedsView {
  items: NeedItem[]
}
