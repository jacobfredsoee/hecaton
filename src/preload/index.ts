import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  EVENT_CHANNEL,
  REQUEST_CHANNEL,
  type HecatonApi,
  type IpcEventMessage
} from '../shared/ipc'

type Handler = (payload: unknown) => void

// One ipcRenderer listener for all events, routed by name, however many
// subscriptions the window makes.
const handlersByEvent = new Map<string, Set<Handler>>()

ipcRenderer.on(EVENT_CHANNEL, (_event: IpcRendererEvent, message: IpcEventMessage) => {
  for (const handler of [...(handlersByEvent.get(message.name) ?? [])]) {
    try {
      handler(message.payload)
    } catch (error) {
      console.error(`A handler for ${message.name} failed:`, error)
    }
  }
})

// The window gets these two functions and nothing else. No raw ipcRenderer,
// and handlers get the payload only, never the Electron event.
const api: HecatonApi = {
  request: (name, ...args) => ipcRenderer.invoke(REQUEST_CHANNEL, name, args[0]),
  subscribe: (name, handler) => {
    // Wrapped, so subscribing the same function twice makes two subscriptions.
    const subscription: Handler = (payload) => handler(payload as Parameters<typeof handler>[0])
    let handlers = handlersByEvent.get(name)
    if (!handlers) {
      handlers = new Set()
      handlersByEvent.set(name, handlers)
    }
    handlers.add(subscription)
    return () => {
      handlers.delete(subscription)
    }
  }
}

contextBridge.exposeInMainWorld('hecaton', api)
