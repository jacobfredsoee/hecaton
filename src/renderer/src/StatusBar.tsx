import type { JSX } from 'react'
import { useAppInfo } from './appInfo'

/** The footer along the bottom of the window. Shows the app name and version. */
export function StatusBar(): JSX.Element {
  const info = useAppInfo()
  return <footer className="status-bar">{info ? `${info.name} ${info.version}` : null}</footer>
}
