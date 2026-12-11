import type { JSX } from 'react'
import { StatusBar } from './StatusBar'

/** The window layout from design section 16. Placeholders only for now. */
export function App(): JSX.Element {
  return (
    <div className="app">
      <nav className="tab-bar" aria-label="Projects" />
      <div className="panes">
        <Pane id="agents" title="Agents" placeholder="No agents yet." />
        <Pane id="terminal" title="Terminal" placeholder="No session selected." />
        <Pane id="issues" title="Issues" placeholder="No issues yet." />
      </div>
      <StatusBar />
    </div>
  )
}

interface PaneProps {
  id: string
  title: string
  placeholder: string
}

function Pane({ id, title, placeholder }: PaneProps): JSX.Element {
  const headingId = `${id}-heading`
  return (
    <section className={`pane pane-${id}`} aria-labelledby={headingId}>
      <h2 id={headingId} className="pane-title">
        {title}
      </h2>
      <p className="placeholder">{placeholder}</p>
    </section>
  )
}
