import type { JSX } from 'react'
import type { Emblem } from '../../../shared/agent-types'
import { EmblemImage } from './EmblemImage'

interface EmblemButtonProps {
  emblem: Emblem
  /**
   * Written under the emblem, inside the button. It is the button's accessible
   * name too, so what you see and what a screen reader says match.
   */
  name: string
  title: string
  /**
   * While what a click does runs: the emblem dims under a turning ring. The
   * click handler is what ignores a second click.
   */
  busy: boolean
  disabled?: boolean
  /** Whether a toggle is on. Left out for a button that is not a toggle. */
  pressed?: boolean
  onClick: () => void
}

/**
 * A button of the agent bar drawn as an emblem with its name under it (#141):
 * an agent type's icon, and the keep-awake toggle, so the two look alike. The
 * tile, the border, the hover, the busy ring and the name are in `.emblem-button`
 * in the stylesheet, for both.
 */
export function EmblemButton({
  emblem,
  name,
  title,
  busy,
  disabled,
  pressed,
  onClick
}: EmblemButtonProps): JSX.Element {
  return (
    <button
      type="button"
      className="emblem-button"
      title={title}
      disabled={disabled}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      onClick={onClick}
    >
      <span className="emblem-art">
        <EmblemImage emblem={emblem} />
      </span>
      <span className="emblem-name">{name}</span>
    </button>
  )
}
