import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  EVENT_CHANNEL,
  REQUEST_CHANNEL,
  type HecatonApi,
  type IpcEventMessage
} from '../shared/ipc'

// The window gets these two functions and nothing else. No raw ipcRenderer,
// and handlers get the payload only, never the Electron event.
const api: HecatonApi = {
  request: (name, ...args) => ipcRenderer.invoke(REQUEST_CHANNEL, name, args[0]),
  subscribe: (name, handler) => {
    const listener = (_event: IpcRendererEvent, message: IpcEventMessage): void => {
      if (message.name === name) {
        handler(message.payload as Parameters<typeof handler>[0])
      }
    }
    ipcRenderer.on(EVENT_CHANNEL, listener)
    return () => {
      ipcRenderer.removeListener(EVENT_CHANNEL, listener)
    }
  }
}

contextBridge.exposeInMainWorld('hecaton', api)
