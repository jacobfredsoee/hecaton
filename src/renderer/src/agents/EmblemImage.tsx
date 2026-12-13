import type { JSX } from 'react'
import type { Emblem, EmblemPaint } from '../../../shared/agent-types'

/** An emblem paint as the colour the stylesheet gives it. */
function paint(name: EmblemPaint): string {
  return `var(--emblem-${name})`
}

/**
 * An emblem (#131, #154), drawn on the tile that is the button's background:
 * its one picture, shape by shape, in the app icon's colours. An agent type's
 * icon and the keep-awake toggle (#141).
 */
export function EmblemImage({ emblem }: { emblem: Emblem }): JSX.Element {
  return (
    <svg viewBox={emblem.viewBox} aria-hidden="true">
      {emblem.charge.map((shape, index) => (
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
