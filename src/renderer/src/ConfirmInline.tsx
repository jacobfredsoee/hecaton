import type { JSX, ReactNode } from 'react'

/**
 * The question the window asks before it does something it cannot take back:
 * `children` is the question, `action` the button that does it, and Cancel
 * the other. The dialog is found by its `label`. `className` is `confirm-inline`
 * under a row, and `confirm` for the one that floats under the project tabs.
 */
export function ConfirmInline({
  label,
  action,
  onConfirm,
  onCancel,
  className = 'confirm-inline',
  children
}: {
  label: string
  action: string
  onConfirm(): void
  onCancel(): void
  className?: 'confirm-inline' | 'confirm'
  children: ReactNode
}): JSX.Element {
  return (
    <div className={className} role="dialog" aria-label={label}>
      <p>{children}</p>
      <button type="button" onClick={onConfirm}>
        {action}
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
