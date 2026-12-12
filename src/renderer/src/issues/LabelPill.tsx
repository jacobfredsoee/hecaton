import type { JSX } from 'react'
import { labelColour } from '../theme/labels'

// A label as a pill in its colour (#125), the same in the issue list, the
// issue view and the label filter. The name comes from GitHub and is only
// ever rendered as text.

export function LabelPill({ name, className }: { name: string; className?: string }): JSX.Element {
  const colour = labelColour(name)
  return (
    <span
      className={className ? `issue-label ${className}` : 'issue-label'}
      style={
        colour
          ? { backgroundColor: colour.fill, borderColor: colour.fill, color: colour.text }
          : undefined
      }
    >
      {name}
    </span>
  )
}
