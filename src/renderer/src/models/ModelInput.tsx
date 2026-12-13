import type { JSX } from 'react'
import { MODEL_ALIASES, MODEL_NAME } from '../../../shared/models'

interface ModelInputProps {
  id: string
  value: string
  /** Shown when empty: what empty means here, such as Default or the role file's model. */
  placeholder: string
  onChange(value: string): void
  /**
   * For a field with no visible label, such as in the agent bar (#165): its
   * accessible name, and its tooltip while the model is not wrong.
   */
  label?: string
  disabled?: boolean
}

/**
 * A model choice (#39): empty for the default, Claude Code's aliases offered,
 * and any full model name typed in. No list of model names that could go stale.
 */
export function modelProblem(value: string): string | null {
  const model = value.trim()
  return model === '' || MODEL_NAME.test(model)
    ? null
    : `"${model}" is not a model. Use an alias such as opus, or a full model name such as claude-opus-5-5.`
}

export function ModelInput({
  id,
  value,
  placeholder,
  onChange,
  label,
  disabled
}: ModelInputProps): JSX.Element {
  const problem = modelProblem(value)
  return (
    <>
      <input
        id={id}
        list={`${id}-aliases`}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        title={problem ?? label}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={`${id}-aliases`}>
        {MODEL_ALIASES.map((alias) => (
          <option key={alias} value={alias} />
        ))}
      </datalist>
    </>
  )
}
