import type { JSX } from 'react'

/**
 * The arrow at the right end of the Model field (#164) and the Effort field
 * (#179): an 8 by 5 chevron in the colour of the element it is in. One drawing
 * for both, so the two fields' arrows are the same.
 */
export function FieldArrow(): JSX.Element {
  return (
    <svg viewBox="0 0 8 5" width="8" height="5" aria-hidden="true">
      <path d="M1 1l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}
