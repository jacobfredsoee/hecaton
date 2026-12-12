import { useState, type JSX } from 'react'
import { AGENT_TYPES, type AgentIcon, type BarAgentType } from '../../../shared/agent-types'
import type { Effort } from '../../../shared/effort'
import type { ProjectView } from '../../../shared/projects'
import { KeepAwakeToggle } from '../keep-awake/KeepAwakeToggle'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'
import type { AgentStarter } from './useAgentStarter'

interface AgentBarProps {
  /** The selected project. With none, the icons and their choices are disabled. */
  project: ProjectView | null
  /** Starts agents the way New agent does, whose failures show in the agents pane. */
  starter: AgentStarter
}

/** What every icon's tooltip says after the type's own description. */
const STARTS_ON = 'Starts on the model and effort chosen below.'

/**
 * The bar under the project tabs (#113): an icon per agent type at its left,
 * each with its model and effort under it. A click on an icon starts a fresh
 * agent of that type in the selected project. Its right end holds the
 * toggles for the whole app: keep awake (#114).
 */
export function AgentBar({ project, starter }: AgentBarProps): JSX.Element {
  return (
    <section className="agent-bar" aria-label="Agent bar">
      <div className="agent-types">
        {AGENT_TYPES.map((type) => (
          <AgentTypeColumn
            // A fresh column per project, starting from that project's choices.
            key={`${project?.id ?? ''} ${type.id}`}
            type={type}
            project={project}
            starter={starter}
          />
        ))}
      </div>
      <div className="bar-toggles">
        <KeepAwakeToggle />
      </div>
    </section>
  )
}

function AgentTypeColumn({
  type,
  project,
  starter
}: {
  type: BarAgentType
  project: ProjectView | null
  starter: AgentStarter
}): JSX.Element {
  const stored = project?.agentChoices[type.id]
  /** The model as typed; empty for Default. Kept once it is a model. */
  const [model, setModel] = useState(stored?.model ?? '')
  const [effort, setEffort] = useState<Effort | null>(stored?.effort ?? null)
  const disabled = project === null
  const id = `agent-bar-${type.id}`

  // Choosing starts nothing: it is kept for this project and type (#113).
  const keep = (next: { model: string; effort: Effort | null }): void => {
    if (!project || modelProblem(next.model)) return
    void window.hecaton.request('projects.setAgentChoice', {
      id: project.id,
      agentType: type.id,
      model: next.model.trim() || null,
      effort: next.effort
    })
  }

  const start = (): void => {
    switch (type.starts.kind) {
      case 'chat':
        starter.startChat({ model, effort })
        return
    }
  }

  return (
    <div className="agent-type">
      <button
        type="button"
        className="agent-type-icon"
        aria-label={type.name}
        title={`${type.name}\n${type.description} ${STARTS_ON}`}
        disabled={disabled}
        // Busy while a start runs: a second click does nothing then.
        aria-busy={starter.starting || undefined}
        onClick={start}
      >
        <AgentIconImage icon={type.icon} />
      </button>
      <label htmlFor={`${id}-model`}>Model</label>
      <ModelInput
        id={`${id}-model`}
        value={model}
        placeholder="Default"
        disabled={disabled}
        onChange={(value) => {
          setModel(value)
          keep({ model: value, effort })
        }}
      />
      <label htmlFor={`${id}-effort`}>Effort</label>
      <EffortSelect
        id={`${id}-effort`}
        value={effort}
        defaultLabel="Default"
        disabled={disabled}
        onChange={(value) => {
          setEffort(value)
          keep({ model, effort: value })
        }}
      />
    </div>
  )
}

/** An agent type's icon, drawn from its paths in the colour of the button's text. */
function AgentIconImage({ icon }: { icon: AgentIcon }): JSX.Element {
  return (
    <svg viewBox={icon.viewBox} aria-hidden="true">
      {icon.paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}
