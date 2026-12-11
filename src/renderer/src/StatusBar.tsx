import { useEffect, useState, type JSX } from 'react'
import type { AppInfo } from '../../shared/ipc'

/** The footer along the bottom of the window. Shows the app name and version. */
export function StatusBar(): JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)

  useEffect(() => {
    let current = true
    void window.hecaton.request('app.getInfo').then((result) => {
      if (!current) return
      if (result.ok) {
        setInfo(result.value)
      } else {
        console.error(`app.getInfo failed: ${result.error.code}: ${result.error.message}`)
      }
    })
    return () => {
      current = false
    }
  }, [])

  return <footer className="status-bar">{info ? `${info.name} ${info.version}` : null}</footer>
}
