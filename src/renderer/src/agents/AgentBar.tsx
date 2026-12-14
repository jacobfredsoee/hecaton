import { useState, type JSX } from 'react'
import { AGENT_TYPES, type BarAgentType } from '../../../shared/agent-types'
import type { Effort } from '../../../shared/effort'
import { EMBLEMS } from '../../../shared/emblems'
import type { ProjectView } from '../../../shared/projects'
import { AppearanceSwitch } from '../appearance/AppearanceSwitch'
import { KeepAwakeToggle } from '../keep-awake/KeepAwakeToggle'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'
import { EmblemButton } from './EmblemButton'
import type { AgentStarter } from './useAgentStarter'

interface AgentBarProps {
  /** The selected project. With none, the icons and their choices are disabled. */
  project: ProjectView | null
  /** Starts agents the way the trust row and Talk about it do; failures show in the agents pane. */
  starter: AgentStarter
}

/** What every icon's tooltip says on its last line, after what the type starts. */
const STARTS_ON = 'Starts on the model and effort chosen below.'

/**
 * The bar under the project tabs (#113): an icon per agent type at its left,
 * each with its name in it (#141) and its model and effort under it, one
 * column of one width with no labels (#165). A click
 * on an icon starts a fresh agent of that type in the selected project. Its
 * right end holds the toggles for the whole app: keep awake (#114), with the
 * Light, System, Dark switch under it (#163).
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
        <AppearanceSwitch />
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
      <EmblemButton
        emblem={EMBLEMS[type.emblem].large}
        name={type.name}
        title={`${type.name}\n${type.description}\n${STARTS_ON}`}
        disabled={disabled}
        // Busy while a start runs: a second click does nothing then.
        busy={starter.starting}
        onClick={start}
      />
      {/* No visible labels (#165): each field says what it is when empty, and
          is named Model or Effort for a screen reader and in its tooltip. */}
      <ModelInput
        id={`${id}-model`}
        label="Model"
        value={model}
        placeholder="Default model"
        disabled={disabled}
        onChange={(value) => {
          setModel(value)
          keep({ model: value, effort })
        }}
      />
      <EffortSelect
        id={`${id}-effort`}
        label="Effort"
        value={effort}
        defaultLabel="Default effort"
        disabled={disabled}
        onChange={(value) => {
          setEffort(value)
          keep({ model, effort: value })
        }}
      />
    </div>
  )
}
