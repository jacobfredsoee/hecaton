import { useEffect, useRef, useState, type JSX } from 'react'
import { AgentBar } from './agents/AgentBar'
import { AgentsPane, type AgentSelection } from './agents/AgentsPane'
import { agentTerminalIds, useAgents } from './agents/useAgents'
import { PairStrip } from './agents/PairStrip'
import { useAgentStarter } from './agents/useAgentStarter'
import { IssuesPane } from './issues/IssuesPane'
import { IssueView } from './issues/IssueView'
import { PaneHandle } from './layout/PaneHandle'
import { usePaneWidths } from './layout/usePaneWidths'
import { ProjectBox } from './projects/ProjectBox'
import { ProjectTabs } from './projects/ProjectTabs'
import { SettingsDialog } from './projects/SettingsDialog'
import { useActivity } from './projects/useActivity'
import { useProjects } from './projects/useProjects'
import { StatusBar } from './StatusBar'
import { TerminalPane } from './terminals/TerminalPane'
import { useNeeds } from './useNeeds'

type Selection = AgentSelection | { kind: 'dev'; terminalId: string }

/** The issue shown in the middle, per project (#85). Kept while the app runs, not across restarts. */
type IssueSelections = Readonly<Record<string, string>>

function withIssue(
  current: IssueSelections,
  projectId: string,
  key: string | null
): IssueSelections {
  const next = { ...current }
  if (key) next[projectId] = key
  else delete next[projectId]
  return next
}

/** The window layout from design section 16. */
export function App(): JSX.Element {
  const projects = useProjects()
  const projectId = projects?.selectedProjectId ?? null
  const agents = useAgents(projectId)
  const [chosenSelection, setSelection] = useState<Selection | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [issueSelections, setIssueSelections] = useState<IssueSelections>({})
  const selectedIssueKey = projectId ? (issueSelections[projectId] ?? null) : null
  const selectIssue = (key: string | null): void => {
    if (projectId) setIssueSelections((current) => withIssue(current, projectId, key))
  }
  // Showing a terminal again closes the project's issue view; terminals keep running meanwhile.
  const select = (next: Selection | null): void => {
    setSelection(next)
    selectIssue(null)
  }
  const selectedProject = projects?.projects.find((project) => project.id === projectId) ?? null
  // New agent and the agent bar start agents the same way, and show it the same way (#113).
  const starter = useAgentStarter(projectId, select)
  const needs = useNeeds()
  const activity = useActivity()
  const panesRef = useRef<HTMLDivElement>(null)
  const layout = usePaneWidths(panesRef)
  const needsByProject = new Map<string, number>()
  for (const item of needs) {
    needsByProject.set(item.projectId, (needsByProject.get(item.projectId) ?? 0) + 1)
  }
  const needsYou = new Set(needs.flatMap((item) => (item.sessionId ? [item.sessionId] : [])))

  // A clicked notification: the main process selected its project; show its agent.
  useEffect(
    () =>
      window.hecaton.subscribe('needs.open', ({ projectId: openedProject, sessionId }) => {
        if (!sessionId) return
        setSelection({ kind: 'agent', sessionId })
        setIssueSelections((current) => withIssue(current, openedProject, null))
      }),
    []
  )

  // An agent restarted on another model is a new session: keep showing it.
  const allAgents = [
    ...(agents?.agents ?? []),
    ...(agents?.stoppedAgents ?? []),
    ...(agents?.pairs.flatMap((pair) => pair.agents) ?? [])
  ]
  const chosen = chosenSelection
  const successor =
    chosen?.kind === 'agent' &&
    !allAgents.some((candidate) => candidate.sessionId === chosen.sessionId)
      ? allAgents.find((candidate) => candidate.replaces?.includes(chosen.sessionId))
      : undefined
  const selection: Selection | null = successor
    ? { kind: 'agent', sessionId: successor.sessionId }
    : chosen

  const agent =
    selection?.kind === 'agent'
      ? (allAgents.find((candidate) => candidate.sessionId === selection.sessionId) ?? null)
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
  // The selected issue's talk, running or stopped (#123). The main process decides on a click.
  const issueTalk = selectedIssueKey
    ? [...(agents?.agents ?? []), ...(agents?.stoppedAgents ?? [])].find(
        (candidate) => candidate.talkAbout === selectedIssueKey
      )
    : undefined

  return (
    <div className="app">
      <ProjectTabs
        state={projects}
        onOpenSettings={() => setSettingsOpen(true)}
        needs={needsByProject}
        activity={activity}
      />
      <AgentBar project={selectedProject} starter={starter} />
      <div
        ref={panesRef}
        className="panes"
        data-resizing={layout.resizing || undefined}
        style={{
          gridTemplateColumns: `${layout.shown.agents}px minmax(0, 1fr) ${layout.shown.issues}px`
        }}
      >
        <AgentsPane
          projectId={projectId}
          view={agents}
          selection={selection?.kind === 'dev' ? null : selection}
          onSelect={select}
          needsYou={needsYou}
          starter={starter}
        />
        <TerminalPane
          agentTerminalIds={agentTerminalIds(agents)}
          visibleAgentTerminalId={visibleAgentTerminalId}
          title={title}
          stopped={
            agent?.stopped && projectId
              ? {
                  label: agent.label,
                  restart: () =>
                    void window.hecaton.request('agents.resume', {
                      projectId,
                      sessionId: agent.sessionId
                    })
                }
              : null
          }
          visibleDevTerminalId={selection?.kind === 'dev' ? selection.terminalId : null}
          onSelectDevTerminal={(id) => select(id ? { kind: 'dev', terminalId: id } : null)}
          strip={
            selectedPair && projectId ? (
              <PairStrip projectId={projectId} pair={selectedPair} />
            ) : null
          }
          issue={
            projectId && selectedIssueKey ? (
              <IssueView
                key={`${projectId} ${selectedIssueKey}`}
                projectId={projectId}
                issueKey={selectedIssueKey}
                talk={{
                  exists: issueTalk !== undefined,
                  starting: starter.startingTalk === selectedIssueKey,
                  busy: starter.starting,
                  open: () => starter.startTalk(selectedIssueKey)
                }}
                onClose={() => selectIssue(null)}
              />
            ) : null
          }
        />
        <IssuesPane
          projectId={projectId}
          projectBox={<ProjectBox state={projects} />}
          selectedIssueKey={selectedIssueKey}
          onSelectIssue={selectIssue}
        />
        <PaneHandle pane="agents" layout={layout} controls="pane-agents" />
        <PaneHandle pane="issues" layout={layout} controls="pane-issues" />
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
