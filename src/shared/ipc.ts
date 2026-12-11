// The typed contract between the window and the main process. It is the only
// place where requests and events are declared. To add one, add an entry to
// `Requests` or `Events` here, then add its handler in src/main/ipc/handlers.ts.
// TypeScript reports a missing handler.

/** Facts about the running app. */
export interface AppInfo {
  name: string
  version: string
}

/** Where the environment commands run with came from. Never the values: they may hold tokens. */
export interface EnvironmentStatus {
  source: 'login-shell' | 'fallback'
  /** The login shell that was asked. */
  shell: string
  /** Why the login shell was not used, when `source` is `fallback`. */
  reason?: string
}

/**
 * Requests the window can make. Each entry names the argument the window sends
 * and the result it gets back. Use `undefined` for a request without argument.
 */
export interface Requests {
  'app.getInfo': { arg: undefined; result: AppInfo }
  'app.getEnvironment': { arg: undefined; result: EnvironmentStatus }
}

/** Events the main process sends to the window, by name, with their payload. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- empty until the first event
export interface Events {}

export type RequestName = keyof Requests
export type RequestArg<K extends RequestName> = Requests[K]['arg']
export type RequestResult<K extends RequestName> = Requests[K]['result']
export type EventName = keyof Events
export type EventPayload<K extends EventName> = Events[K]

/** Why a request failed. Feature code adds its own codes here. */
export type IpcErrorCode = 'unknown-request' | 'invalid-argument' | 'untrusted-sender' | 'internal'

/** An error as it crosses the boundary: plain data, never a thrown object. */
export interface IpcError {
  code: IpcErrorCode
  message: string
}

/** What every request resolves to. Requests never reject. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: IpcError }

/** The arguments `request` takes after the name: none when the request has no argument. */
export type RequestArgs<K extends RequestName> =
  RequestArg<K> extends undefined ? [arg?: undefined] : [arg: RequestArg<K>]

/** The API the preload script exposes to the window as `window.hecaton`. Nothing else. */
export interface HecatonApi {
  request<K extends RequestName>(
    name: K,
    ...args: RequestArgs<K>
  ): Promise<IpcResult<RequestResult<K>>>
  /** Calls `handler` for every event with this name. Returns a function that unsubscribes. */
  subscribe<K extends EventName>(name: K, handler: (payload: EventPayload<K>) => void): () => void
}

/** The one channel requests travel on: `(name, arg)` in, an `IpcResult` out. */
export const REQUEST_CHANNEL = 'hecaton:request'

/** The one channel events travel on, as `IpcEventMessage`. */
export const EVENT_CHANNEL = 'hecaton:event'

/** An event as it travels on `EVENT_CHANNEL`. */
export interface IpcEventMessage {
  name: string
  payload: unknown
}
