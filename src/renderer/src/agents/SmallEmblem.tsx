import type { JSX } from 'react'
import { emblemAt, type AgentEmblem } from '../../../shared/emblems'
import { EmblemImage } from './EmblemImage'

/**
 * The small emblem in front of an agent's name in the agents pane (#200), on
 * a tile of its own: what the main process says the agent has, drawn small.
 * It adds no words for a screen reader, since the row's name already says the
 * role; its tooltip is the role's title.
 */
export function SmallEmblem({ emblem }: { emblem: AgentEmblem }): JSX.Element {
  return (
    <span className="agent-emblem" data-emblem={emblem.id} title={emblem.title} aria-hidden="true">
      <EmblemImage emblem={emblemAt(emblem, 'small')} letter={emblem.letter} />
    </span>
  )
}
