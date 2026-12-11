import { useState, type JSX } from 'react'
import { AgentsPane, type AgentSelection } from './agents/AgentsPane'
import { agentTerminalIds, useAgents } from './agents/useAgents'
import { PairStrip } from './agents/PairStrip'
import { IssuesPane } from './issues/IssuesPane'
import { ProjectBar } from './projects/ProjectBar'
import { ProjectTabs } from './projects/ProjectTabs'
import { SettingsDialog } from './projects/SettingsDialog'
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
  const [settingsOpen, setSettingsOpen] = useState(false)
  const selectedProject = projects?.projects.find((project) => project.id === projectId) ?? null

  const agent =
    selection?.kind === 'agent'
      ? ([...(agents?.agents ?? []), ...(agents?.pairs.flatMap((pair) => pair.agents) ?? [])].find(
          (candidate) => candidate.sessionId === selection.sessionId
        ) ?? null)
      : null
  const selectedPair =
    selection?.kind === 'agent'
      ? (agents?.pairs.find((pair) =>
          pair.agents.some((candidate) => candidate.sessionId === selection.sessionId)
        ) ?? null)
      : null
  const visibleAgentTerminalId =
    selection?.kind === 'trust' ? (agents?.trust?.terminalId ?? null) : (agent?.terminalId ?? null)
  const title =
    selection?.kind === 'trust' && agents?.trust ? 'Trust this folder' : (agent?.label ?? null)

  return (
    <div className="app">
      <ProjectTabs state={projects} onOpenSettings={() => setSettingsOpen(true)} />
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
          strip={selectedPair ? <PairStrip pair={selectedPair} /> : null}
        />
        <IssuesPane projectId={projectId} />
      </div>
      <StatusBar />
      {settingsOpen && selectedProject ? (
        <SettingsDialog
          key={selectedProject.id}
          projectId={selectedProject.id}
          projectName={selectedProject.name}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  )
}
