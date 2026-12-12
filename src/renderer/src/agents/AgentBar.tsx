import { useId, useState, type JSX } from 'react'
import {
  AGENT_TYPES,
  EMBLEM_ARM_WIDTH,
  EMBLEM_HAND_RADIUS,
  type AgentIcon,
  type BarAgentType,
  type EmblemPaint
} from '../../../shared/agent-types'
import type { Effort } from '../../../shared/effort'
import type { ProjectView } from '../../../shared/projects'
import { KeepAwakeToggle } from '../keep-awake/KeepAwakeToggle'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'
import type { AgentStarter } from './useAgentStarter'

interface AgentBarProps {
  /** The selected project. With none, the icons and their choices are disabled. */
  project: ProjectView | null
  /** Starts agents the way the trust row and Talk about it do; failures show in the agents pane. */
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

/** An emblem paint as the colour the stylesheet gives it. */
function paint(name: EmblemPaint): string {
  return `var(--emblem-${name})`
}

/**
 * An agent type's emblem (#131), drawn in the app icon's colours on the tile
 * that is the button's background: the arms, coral to gold, then the hands,
 * then the charge in front.
 */
function AgentIconImage({ icon }: { icon: AgentIcon }): JSX.Element {
  // Each arm has its gradient, and two icons on the page must not share an id.
  const prefix = `emblem-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox={icon.viewBox} aria-hidden="true">
      <defs>
        {icon.arms.map(({ from, hand }, index) => (
          <linearGradient
            key={index}
            id={`${prefix}-arm-${index}`}
            gradientUnits="userSpaceOnUse"
            x1={from[0]}
            y1={from[1]}
            x2={hand[0]}
            y2={hand[1]}
          >
            <stop offset="0" style={{ stopColor: 'var(--emblem-arm-from)' }} />
            <stop offset="1" style={{ stopColor: 'var(--emblem-arm-to)' }} />
          </linearGradient>
        ))}
      </defs>
      {icon.arms.map(({ from, hand }, index) => (
        <line
          key={index}
          x1={from[0]}
          y1={from[1]}
          x2={hand[0]}
          y2={hand[1]}
          stroke={`url(#${prefix}-arm-${index})`}
          strokeWidth={EMBLEM_ARM_WIDTH}
          strokeLinecap="round"
        />
      ))}
      {icon.arms.map(({ hand }, index) => (
        <circle
          key={index}
          cx={hand[0]}
          cy={hand[1]}
          r={EMBLEM_HAND_RADIUS}
          style={{ fill: 'var(--emblem-hand)' }}
        />
      ))}
      {icon.charge.map((shape, index) => (
        <path
          key={index}
          d={shape.d}
          strokeWidth={shape.line?.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            fill: shape.fill ? paint(shape.fill) : 'none',
            stroke: shape.line ? paint(shape.line.paint) : 'none'
          }}
        />
      ))}
    </svg>
  )
}
