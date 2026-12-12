// Connects the typed IPC contract to Electron.

import { BrowserWindow, ipcMain, type WebContents } from 'electron'
import { EVENT_CHANNEL, REQUEST_CHANNEL, type Events, type Requests } from '../../shared/ipc'
import {
  createEventEmitter,
  createEventOutbox,
  createRequestDispatcher,
  type RequestHandlers
} from './registry'

/** Handles every request from the window. Call once, before the window loads. */
export function registerIpc(
  handlers: RequestHandlers<Requests>,
  isTrustedSender: (url: string) => boolean
): void {
  const dispatch = createRequestDispatcher(handlers, {
    isTrustedSender,
    onInternalError: (error, requestName) => {
      console.error(`Request ${requestName} failed:`, error)
    }
  })
  ipcMain.handle(REQUEST_CHANNEL, (event, name: unknown, arg: unknown) =>
    dispatch({ name, arg, senderUrl: event.senderFrame?.url })
  )
}

const outbox = createEventOutbox((message) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(EVENT_CHANNEL, message)
  }
})

/** Sends an event to every window, once the window's page has loaded. */
export const emitEvent = createEventEmitter<Events>((message) => outbox.send(message))

/**
 * Events wait while the window's page loads, and also before the window
 * exists, so none is sent where nothing listens yet (#92). Call it right after
 * creating the window.
 */
export function sendEventsOnceLoaded(contents: WebContents): void {
  contents.on('did-start-loading', () => outbox.hold())
  // After the page's scripts ran and subscribed, also when the load failed.
  contents.on('did-stop-loading', () => outbox.release())
}
