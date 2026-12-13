import type { JSX } from 'react'
import { EFFORT_LEVELS, isEffort, type Effort } from '../../../shared/effort'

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
  disabled?: boolean
}

/** An effort choice (#103): the default, or one of the five levels of `claude --effort`. */
export function EffortSelect({
  id,
  value,
  defaultLabel,
  onChange,
  label,
  disabled
}: EffortSelectProps): JSX.Element {
  return (
    <select
      id={id}
      value={value ?? ''}
      aria-label={label}
      title={label}
      disabled={disabled}
      onChange={(event) => onChange(isEffort(event.target.value) ? event.target.value : null)}
    >
      <option value="">{defaultLabel}</option>
      {EFFORT_LEVELS.map((level) => (
        <option key={level} value={level}>
          {level}
        </option>
      ))}
    </select>
  )
}
