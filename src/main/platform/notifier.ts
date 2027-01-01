// System notifications and the Dock badge, through Electron.

import { app, Notification } from 'electron'
import type { NeedItem } from '../../shared/notifications'
import type { Notifier } from '../notifications/service'

/** Notifications still on screen. Kept, so their click handlers are not collected. */
const shown = new Set<Notification>()

/**
 * Keeps every system notification and the Dock badge off your screen, for an
 * app a test launched. It replaces what `electronNotifier` calls, not the
 * notifier, so a test can still record it with `recordNotifications` in
 * e2e/launch.ts, which replaces the same calls later (#581).
 */
export function silenceNotifications(): void {
  Notification.prototype.show = () => {}
  app.setBadgeCount = () => true
}

export const electronNotifier: Notifier = {
  show(item: NeedItem, onClick: () => void): void {
    if (!Notification.isSupported()) return
    const notification = new Notification({ title: item.title, body: item.body })
    shown.add(notification)
    notification.on('click', () => {
      shown.delete(notification)
      onClick()
    })
    notification.on('close', () => shown.delete(notification))
    notification.show()
  },
  setBadgeCount(count: number): void {
    // The Dock icon on macOS, the launcher on some Linux desktops. Elsewhere it does nothing.
    app.setBadgeCount(count)
  }
}
