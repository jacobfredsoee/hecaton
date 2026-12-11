import type { JSX } from 'react'
import { IssuesPane } from './issues/IssuesPane'
import { ProjectBar } from './projects/ProjectBar'
import { ProjectTabs } from './projects/ProjectTabs'
import { useProjects } from './projects/useProjects'
import { StatusBar } from './StatusBar'
import { TerminalPane } from './terminals/TerminalPane'

/** The window layout from design section 16. */
export function App(): JSX.Element {
  const projects = useProjects()
  return (
    <div className="app">
      <ProjectTabs state={projects} />
      <ProjectBar state={projects} />
      <div className="panes">
        <Pane id="agents" title="Agents" placeholder="No agents yet." />
        <TerminalPane />
        <IssuesPane projectId={projects?.selectedProjectId ?? null} />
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
