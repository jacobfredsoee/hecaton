import { useEffect, useState } from 'react'
import type { AppInfo } from '../../shared/ipc'

let request: Promise<AppInfo | null> | undefined

/** The app's name, version and development flag. Fetched once for the whole window. */
export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    let current = true
    request ??= window.hecaton.request('app.getInfo').then((result) => {
      if (result.ok) return result.value
      console.error(`app.getInfo failed: ${result.error.code}: ${result.error.message}`)
      return null
    })
    void request.then((value) => {
      if (current) setInfo(value)
    })
    return () => {
      current = false
    }
  }, [])
  return info
}
