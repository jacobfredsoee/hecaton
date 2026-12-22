import { useCallback, useEffect, useRef, useState } from 'react'
import type { IpcResult } from '../../../shared/ipc'
import { DEFAULT_LAYOUT, type Layout } from '../../../shared/layout'

/** One part of the layout the main process keeps: its value now, and the two ways to change it. */
export interface KeptLayout<K extends keyof Layout> {
  /** The value, as the main process keeps it, or as a change in progress has it. */
  value: Layout[K]
  /** Shows a new value at once, without keeping it. For a change in progress. */
  show(value: Layout[K]): void
  /** Shows a new value and has the main process keep it. */
  save(value: Layout[K]): void
}

/**
 * One part of the layout the main process keeps in layout.json (#524), read
 * and written the same way for every part. It starts at the part's default,
 * asks `layout.get` once and takes its field from the answer, unless a change
 * was made before it arrived: that change wins. `keep` is the one request that
 * differs per part: it has the main process keep a new value. A failed write
 * is logged here, naming the field. Pass a `keep` that stays the same between
 * renders, such as one defined at module level.
 */
export function useKeptLayout<K extends keyof Layout>(
  field: K,
  keep: (value: Layout[K]) => Promise<IpcResult<unknown>>
): KeptLayout<K> {
  const [value, setValue] = useState<Layout[K]>(DEFAULT_LAYOUT[field])
  // A change made before the stored layout arrives wins over it.
  const changed = useRef(false)

  useEffect(() => {
    let current = true
    void window.hecaton.request('layout.get').then((result) => {
      if (current && result.ok && !changed.current) setValue(result.value[field])
    })
    return () => {
      current = false
    }
  }, [field])

  const show = useCallback((next: Layout[K]) => {
    changed.current = true
    setValue(next)
  }, [])

  const save = useCallback(
    (next: Layout[K]) => {
      show(next)
      void keep(next).then((result) => {
        if (!result.ok) console.error(`Keeping ${field} failed: ${result.error.message}`)
      })
    },
    [show, keep, field]
  )

  return { value, show, save }
}
