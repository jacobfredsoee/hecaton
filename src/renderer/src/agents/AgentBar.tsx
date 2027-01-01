import { Fragment, useState, type JSX } from 'react'
import {
  AGENT_TYPES,
  agentTypeEmblem,
  ROLE_CHOICE_EMPTY,
  ROLE_STARTS_ON,
  roleChoiceKey,
  type AgentChoiceKey
} from '../../../shared/agent-types'
import type { Effort } from '../../../shared/effort'
import { emblemAt, type AgentEmblem } from '../../../shared/emblems'
import type { ProjectView } from '../../../shared/projects'
import { AppearanceSwitch } from '../appearance/AppearanceSwitch'
import { KeepAwakeToggle } from '../keep-awake/KeepAwakeToggle'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput, modelProblem } from '../models/ModelInput'
import { EmblemButton } from './EmblemButton'
import type { AgentStarter, StartChoice } from './useAgentStarter'

interface AgentBarProps {
  /** The selected project. With none, the icons and their choices are disabled. */
  project: ProjectView | null
  /** Starts agents the way the trust row and Talk about it do; failures show in the agents pane. */
  starter: AgentStarter
}

/** What Generalist's tooltip says on its last line, after what it starts. */
const STARTS_ON = 'Starts on the model and effort chosen below.'

/** One icon of the bar, with its model and effort under it. */
interface BarColumn {
  /** Its key in the kept choices: `general`, or `role:<name>` (#201). */
  key: AgentChoiceKey
  /** Written under its emblem, the button's accessible name, and the name of its column. */
  name: string
  /** Its tooltip, from its name on. */
  title: string
  emblem: AgentEmblem
  /** Its Model and Effort fields' tooltips: their names, then what empty means, if they say. */
  fieldNote: string | null
  /** A custom role's (#610): the bar draws a line before the first. */
  custom: boolean
  start(choice: StartChoice): void
}

/**
 * The bar under the project tabs (#113): Generalist, then every role the
 * project has on (#201), the built-in roles, then a line and the custom roles
 * (#610), each with its name in it (#141) and its model and
 * effort under it, one column of one width with no labels (#165). A click on
 * an icon starts a fresh agent of that type or role in the selected project.
 * The main process sends the roles with the project, so the bar follows the
 * settings' switches and your roles folder. More icons than fit scroll
 * sideways in their part of the bar. Its right end holds the toggles for the
 * whole app, always in view: keep awake (#114), with the Light, System, Dark
 * switch under it (#163).
 */
export function AgentBar({ project, starter }: AgentBarProps): JSX.Element {
  const columns: BarColumn[] = [
    ...AGENT_TYPES.map((type) => ({
      key: type.id,
      name: type.name,
      title: `${type.name}\n${type.description}\n${STARTS_ON}`,
      emblem: agentTypeEmblem(type.id),
      fieldNote: null,
      custom: false,
      start: (choice: StartChoice) => {
        starter.startChat(choice)
      }
    })),
    ...(project?.barRoles ?? []).map((role) => ({
      key: roleChoiceKey(role.name),
      name: role.title,
      title: `${role.title}\n${role.description}\n${ROLE_STARTS_ON}`,
      emblem: role.emblem,
      fieldNote: ROLE_CHOICE_EMPTY,
      custom: role.custom,
      start: (choice: StartChoice) => {
        starter.startRole(role.name, choice)
      }
    }))
  ]
  const firstCustom = columns.findIndex((column) => column.custom)
  return (
    <section className="agent-bar" aria-label="Agent bar">
      <div className="agent-types">
        {columns.map((column, at) => (
          // A fresh column per project, starting from that project's choices.
          <Fragment key={`${project?.id ?? ''} ${column.key}`}>
            {/* Between the built-in roles and the custom ones (#610): decoration only. */}
            {at === firstCustom ? <div className="agent-types-line" aria-hidden="true" /> : null}
            <AgentColumn column={column} project={project} starter={starter} />
          </Fragment>
        ))}
      </div>
      <div className="bar-toggles">
        <KeepAwakeToggle />
        <AppearanceSwitch />
      </div>
    </section>
  )
}

function AgentColumn({
  column,
  project,
  starter
}: {
  column: BarColumn
  project: ProjectView | null
  starter: AgentStarter
}): JSX.Element {
  const stored = project?.agentChoices[column.key]
  /** The model as typed; empty for Default. Kept once it is a model. */
  const [model, setModel] = useState(stored?.model ?? '')
  const [effort, setEffort] = useState<Effort | null>(stored?.effort ?? null)
  const disabled = project === null
  const id = `agent-bar-${column.key.replace(':', '-')}`
  const tooltip = (name: string): string =>
    column.fieldNote ? `${name}\n${column.fieldNote}` : name

  // Choosing starts nothing: it is kept for this project and icon (#113, #201).
  const keep = (next: { model: string; effort: Effort | null }): void => {
    if (!project || modelProblem(next.model)) return
    void window.hecaton.request('projects.setAgentChoice', {
      id: project.id,
      agentType: column.key,
      model: next.model.trim() || null,
      effort: next.effort
    })
  }

  return (
    // Named by its icon, so each column's Model and Effort are told apart (#201).
    <div className="agent-type" role="group" aria-label={column.name}>
      <EmblemButton
        emblem={emblemAt(column.emblem, 'large')}
        letter={column.emblem.letter}
        name={column.name}
        title={column.title}
        disabled={disabled}
        // Busy while it starts; meanwhile no icon starts anything (the starter ignores it).
        busy={starter.starting && starter.startingKey === column.key}
        onClick={() => column.start({ model, effort })}
      />
      {/* No visible labels (#165): each field says what it is when empty, and
          is named Model or Effort for a screen reader and in its tooltip. */}
      <ModelInput
        id={`${id}-model`}
        label="Model"
        tooltip={tooltip('Model')}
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
        tooltip={tooltip('Effort')}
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
