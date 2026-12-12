import { useId, type JSX } from 'react'
import {
  EMBLEM_ARM_WIDTH,
  EMBLEM_HAND_RADIUS,
  type Emblem,
  type EmblemPaint
} from '../../../shared/agent-types'

/** An emblem paint as the colour the stylesheet gives it. */
function paint(name: EmblemPaint): string {
  return `var(--emblem-${name})`
}

/**
 * An emblem (#131), drawn in the app icon's colours on the tile that is the
 * button's background: the arms, coral to gold, then the hands, then the
 * charge in front. An agent type's icon and the keep-awake toggle (#141).
 */
export function EmblemImage({ emblem }: { emblem: Emblem }): JSX.Element {
  // Each arm has its gradient, and two emblems on the page must not share an id.
  const prefix = `emblem-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox={emblem.viewBox} aria-hidden="true">
      <defs>
        {emblem.arms.map(({ from, hand }, index) => (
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
      {emblem.arms.map(({ from, hand }, index) => (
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
      {emblem.arms.map(({ hand }, index) => (
        <circle
          key={index}
          cx={hand[0]}
          cy={hand[1]}
          r={EMBLEM_HAND_RADIUS}
          style={{ fill: 'var(--emblem-hand)' }}
        />
      ))}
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
