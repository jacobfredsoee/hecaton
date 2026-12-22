import type { JSX } from 'react'
import {
  MIN_PANE_WIDTHS,
  keyPaneWidths,
  maxPaneWidth,
  movePaneWidth,
  resetPaneWidth,
  type PaneWidths,
  type SidePane
} from '../../../shared/layout'
import type { PaneLayout } from './usePaneWidths'
import { useResizeHandle } from './useResizeHandle'

const LABELS: Record<SidePane, string> = {
  agents: 'Resize the agents pane',
  issues: 'Resize the issue list'
}

interface PaneHandleProps {
  pane: SidePane
  layout: PaneLayout
  /** The id of the pane it resizes. */
  controls: string
}

/**
 * The handle on a side pane's inner edge (#75). Drag it, or focus it and use
 * the arrow keys, Home and End. Double-click sets the pane back to its default
 * width. The terminals fit once the drag ends, or the key is released.
 */
export function PaneHandle({ pane, layout, controls }: PaneHandleProps): JSX.Element {
  const { shown, total } = layout
  const { dragging, handlers } = useResizeHandle<PaneWidths>(
    {
      chosen: layout.chosen,
      shown,
      // The agents pane grows to the right, the issue list to the left.
      move: (start, delta) =>
        movePaneWidth(start, pane, start[pane] + (pane === 'agents' ? delta : -delta), total),
      key: (from, key) => keyPaneWidths(from, pane, key, total),
      differ: (a, b) => a[pane] !== b[pane],
      show: layout.show,
      save: layout.save,
      setResizing: layout.setResizing
    },
    'x'
  )

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={LABELS[pane]}
      aria-controls={controls}
      aria-valuemin={MIN_PANE_WIDTHS[pane]}
      aria-valuemax={maxPaneWidth(shown, pane, total)}
      aria-valuenow={shown[pane]}
      tabIndex={0}
      title="Drag to resize. Double-click for the default width."
      className="pane-handle"
      data-pane={pane}
      data-dragging={dragging}
      style={pane === 'agents' ? { left: shown.agents } : { right: shown.issues }}
      {...handlers}
      onDoubleClick={() => layout.save(resetPaneWidth(layout.chosen, pane))}
    />
  )
}
