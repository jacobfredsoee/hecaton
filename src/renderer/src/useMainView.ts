import { useEffect, useState } from 'react'
import type {
  EventName,
  EventPayload,
  IpcResult,
  RequestArg,
  RequestName,
  RequestResult
} from '../../shared/ipc'

/** The requests with no argument whose result is the payload of `E`. */
type ViewRequest<E extends EventName> = {
  [K in RequestName]: RequestArg<K> extends undefined
    ? RequestResult<K> extends EventPayload<E>
      ? K
      : never
    : never
}[RequestName]

/**
 * A view the main process keeps, as it last reported it (#365): asked for
 * once with `request`, then followed with `event`. Null until the first of
 * them arrives. An event that comes before the answer is kept: the answer is
 * no newer, since the main process sends the event of every change it makes.
 */
export function useMainView<E extends EventName>(
  event: E,
  request: ViewRequest<E>
): EventPayload<E> | null {
  const [view, setView] = useState<EventPayload<E> | null>(null)
  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe(event, (next) => {
      if (current) setView(next)
    })
    void window.hecaton.request(request).then((result: IpcResult<unknown>) => {
      // `ViewRequest` lets in only a request whose result is the event's payload.
      if (current && result.ok) setView((previous) => previous ?? (result.value as EventPayload<E>))
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [event, request])
  return view
}
