import type { JSX } from 'react'
import type { Emblem, EmblemPaint } from '../../../shared/emblems'

/** An emblem paint as the colour the stylesheet gives it. */
function paint(name: EmblemPaint): string {
  return `var(--emblem-${name})`
}

/**
 * An emblem (#131, #154), drawn on its tile: its one picture, shape by shape,
 * in the app icon's colours. An agent type's icon, the keep-awake toggle
 * (#141), and the small emblem in front of an agent (#200). The emblem your own
 * roles share writes `letter` where its drawing says, as text: React escapes
 * it, so a role's title never becomes markup. A project role's own drawing
 * (#534) is drawn the same way, from the shapes the main process kept.
 */
export function EmblemImage({
  emblem,
  letter = null
}: {
  emblem: Emblem
  letter?: string | null
}): JSX.Element {
  return (
    <svg viewBox={emblem.viewBox} aria-hidden="true">
      {emblem.charge.map((shape, index) => (
        <path
          key={index}
          d={shape.d}
          transform={shape.transform}
          fillRule={shape.fillRule}
          strokeWidth={shape.line?.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            fill: shape.fill ? paint(shape.fill) : 'none',
            stroke: shape.line ? paint(shape.line.paint) : 'none'
          }}
        />
      ))}
      {emblem.letter && letter ? (
        <text
          className="emblem-letter"
          x={emblem.letter.x}
          y={emblem.letter.y}
          fontSize={emblem.letter.size}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fill: paint(emblem.letter.paint) }}
        >
          {letter}
        </text>
      ) : null}
    </svg>
  )
}
