import type { JSX } from 'react'
import { EFFORT_LEVELS, isEffort, type Effort } from '../../../shared/effort'
import { FieldArrow } from './FieldArrow'

interface EffortSelectProps {
  id: string
  /** A level, or null for the default. */
  value: Effort | null
  /** What the first choice, the default, says: Default, Default effort, or the role file's effort. */
  defaultLabel: string
  onChange(value: Effort | null): void
  /**
   * For a field with no visible label, such as in the agent bar (#165): its
   * accessible name and its tooltip.
   */
  label?: string
  /** Its tooltip, when it says more than `label`, such as what the default means under a role in the agent bar (#201). */
  tooltip?: string
  disabled?: boolean
}

/**
 * An effort choice (#103): the default, or one of the five levels of `claude --effort`.
 *
 * It looks like the Model field next to it (#179): the default in muted text,
 * as the Model field's placeholder, a chosen level in normal text, the same
 * inset, and the same arrow at its right end. The arrow is only drawn: a click
 * anywhere on the field opens the system's list.
 */
export function EffortSelect({
  id,
  value,
  defaultLabel,
  onChange,
  label,
  tooltip,
  disabled
}: EffortSelectProps): JSX.Element {
  return (
    <div className="effort-select">
      <select
        id={id}
        value={value ?? ''}
        aria-label={label}
        title={tooltip ?? label}
        disabled={disabled}
        data-default={value === null ? 'true' : undefined}
        onChange={(event) => onChange(isEffort(event.target.value) ? event.target.value : null)}
      >
        <option value="">{defaultLabel}</option>
        {EFFORT_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level}
          </option>
        ))}
      </select>
      <span className="effort-select-arrow" aria-hidden="true">
        <FieldArrow />
      </span>
    </div>
  )
}
