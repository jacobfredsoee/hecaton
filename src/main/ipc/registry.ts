// Request dispatch and event sending for the typed IPC contract. Pure: no
// Electron imports, so it is unit tested directly. The window is untrusted, so
// the sender and every argument are checked before a handler runs.

import type { z } from 'zod'
import type { IpcError, IpcErrorCode, IpcEventMessage, IpcResult } from '../../shared/ipc'

/** The shape of a request map such as `Requests` in src/shared/ipc.ts. */
export type RequestMap<M> = Record<keyof M, { arg: unknown; result: unknown }>

export interface RequestHandler<Arg, Result> {
  /** Validates the argument from the window. `handle` gets its output. */
  arg: z.ZodType<Arg>
  handle(arg: Arg): Result | Promise<Result>
}

/** One handler per request. TypeScript reports a missing one. */
export type RequestHandlers<M extends RequestMap<M>> = {
  [K in keyof M]: RequestHandler<M[K]['arg'], M[K]['result']>
}

/** Thrown by a handler to fail a request with a specific code. */
export class IpcFailure extends Error {
  constructor(
    readonly code: IpcErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'IpcFailure'
  }
}

/** A request as it arrives from a window. Every field is untrusted. */
export interface IncomingRequest {
  name: unknown
  arg: unknown
  /** The URL of the frame that sent it, if Electron knows it. */
  senderUrl: string | undefined
}

export interface DispatcherOptions {
  /** Whether a request from this page may be handled at all. */
  isTrustedSender(url: string): boolean
  /** Called with errors that were not an `IpcFailure`, for the log. */
  onInternalError?(error: unknown, requestName: string): void
}

export type Dispatch = (request: IncomingRequest) => Promise<IpcResult<unknown>>

export function createRequestDispatcher<M extends RequestMap<M>>(
  handlers: RequestHandlers<M>,
  options: DispatcherOptions
): Dispatch {
  return async ({ name, arg, senderUrl }) => {
    if (senderUrl === undefined || !options.isTrustedSender(senderUrl)) {
      return failure('untrusted-sender', 'Requests are only accepted from the app window.')
    }
    if (typeof name !== 'string' || !Object.hasOwn(handlers, name)) {
      return failure('unknown-request', `Unknown request: ${describeName(name)}`)
    }
    const handler = handlers[name as keyof M]
    const parsed = handler.arg.safeParse(arg)
    if (!parsed.success) {
      return failure(
        'invalid-argument',
        `Invalid argument for ${name}: ${describeIssues(parsed.error)}`
      )
    }
    try {
      return { ok: true, value: await handler.handle(parsed.data) }
    } catch (error) {
      if (error instanceof IpcFailure) {
        return failure(error.code, error.message)
      }
      options.onInternalError?.(error, name)
      return failure('internal', error instanceof Error ? error.message : 'Unexpected error')
    }
  }
}

/** Sends typed events to the window through `send`. */
export function createEventEmitter<E>(send: (message: IpcEventMessage) => void) {
  return <K extends keyof E & string>(name: K, payload: E[K]): void => {
    send({ name, payload })
  }
}

/**
 * Events on their way to the window's page. While the page loads nothing in it
 * listens yet, and an event sent then is lost: a terminal attached at startup
 * printed its first output into an empty window (#92). So events wait until the
 * page has loaded, and then go out in the order they were sent.
 */
export interface EventOutbox {
  send(message: IpcEventMessage): void
  /** The page started loading: hold every event from now on. */
  hold(): void
  /** The page has loaded: send what was held, and then each event as it comes. */
  release(): void
}

/** An outbox that delivers through `deliver`. It holds events until the first `release`. */
export function createEventOutbox(deliver: (message: IpcEventMessage) => void): EventOutbox {
  let held: IpcEventMessage[] | null = []
  return {
    send: (message) => {
      if (held) held.push(message)
      else deliver(message)
    },
    hold: () => {
      held ??= []
    },
    release: () => {
      const messages = held ?? []
      held = null
      for (const message of messages) deliver(message)
    }
  }
}

function failure(code: IpcErrorCode, message: string): { ok: false; error: IpcError } {
  return { ok: false, error: { code, message } }
}

function describeName(name: unknown): string {
  const text = typeof name === 'string' ? JSON.stringify(name) : typeof name
  return text.length > 80 ? `${text.slice(0, 80)}...` : text
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.map(String).join('.')
      return path ? `${path}: ${issue.message}` : issue.message
    })
    .join('; ')
}
