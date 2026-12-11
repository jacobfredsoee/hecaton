// Connects the typed IPC contract to Electron.

import { BrowserWindow, ipcMain } from 'electron'
import { EVENT_CHANNEL, REQUEST_CHANNEL, type Events, type Requests } from '../../shared/ipc'
import { createEventEmitter, createRequestDispatcher, type RequestHandlers } from './registry'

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

/** Sends an event to every window. */
export const emitEvent = createEventEmitter<Events>((message) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(EVENT_CHANNEL, message)
  }
})
