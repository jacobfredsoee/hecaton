import { useState, type JSX } from 'react'
import { AgentsPane, type AgentSelection } from './agents/AgentsPane'
import { agentTerminalIds, useAgents } from './agents/useAgents'
import { IssuesPane } from './issues/IssuesPane'
import { ProjectBar } from './projects/ProjectBar'
import { ProjectTabs } from './projects/ProjectTabs'
import { useProjects } from './projects/useProjects'
import { StatusBar } from './StatusBar'
import { TerminalPane } from './terminals/TerminalPane'

type Selection = AgentSelection | { kind: 'dev'; terminalId: string }

/** The window layout from design section 16. */
export function App(): JSX.Element {
  const projects = useProjects()
  const projectId = projects?.selectedProjectId ?? null
  const agents = useAgents(projectId)
  const [selection, setSelection] = useState<Selection | null>(null)

  const agent =
    selection?.kind === 'agent'
      ? (agents?.agents.find((candidate) => candidate.sessionId === selection.sessionId) ?? null)
      : null
  const visibleAgentTerminalId =
    selection?.kind === 'trust' ? (agents?.trust?.terminalId ?? null) : (agent?.terminalId ?? null)
  const title =
    selection?.kind === 'trust' && agents?.trust ? 'Trust this folder' : (agent?.label ?? null)

  return (
    <div className="app">
      <ProjectTabs state={projects} />
      <ProjectBar state={projects} />
      <div className="panes">
        <AgentsPane
          projectId={projectId}
          view={agents}
          selection={selection?.kind === 'dev' ? null : selection}
          onSelect={setSelection}
        />
        <TerminalPane
          agentTerminalIds={agentTerminalIds(agents)}
          visibleAgentTerminalId={visibleAgentTerminalId}
          title={title}
          stopped={
            agent?.stopped && projectId
              ? {
                  label: agent.label,
                  resume: () =>
                    void window.hecaton.request('agents.resume', {
                      projectId,
                      sessionId: agent.sessionId
                    })
                }
              : null
          }
          visibleDevTerminalId={selection?.kind === 'dev' ? selection.terminalId : null}
          onSelectDevTerminal={(id) => setSelection(id ? { kind: 'dev', terminalId: id } : null)}
        />
        <IssuesPane projectId={projectId} />
      </div>
      <StatusBar />
    </div>
  )
}
