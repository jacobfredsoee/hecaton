import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
  type PointerEvent
} from 'react'
import { ConfirmInline } from '../ConfirmInline'
import { UsageBar } from '../usage/UsageBar'
import type { ProjectActivity } from '../../../shared/activity'
import type { ProjectsState, ProjectView } from '../../../shared/projects'
import {
  moveKeyStep,
  startsDrag,
  tabPlaceText,
  tabShifts,
  dropIndex,
  type TabSpan
} from './tabDrag'
import { onOpenFailed } from './openFailures'
import { useTabScroll } from './useTabScroll'

interface ProjectTabsProps {
  state: ProjectsState | null
  onOpenSettings(): void
  /** How many things need you, by project id. */
  needs: ReadonlyMap<string, number>
  /** The open and working agents in each project, by project id (#82, #502, #510). */
  activity: ReadonlyMap<string, ProjectActivity>
}

/**
 * The mark on the tab of a project with one or more open agents (#510): a
 * small ring that turns slowly while one of them works (#82), and a smaller,
 * still dot while none does. Both are muted and have no number, so the count
 * of what needs you, a filled red pill with a number, stays the more
 * noticeable.
 */
function ActivityIcon({ activity }: { activity: ProjectActivity }): JSX.Element {
  const working = activity.working > 0
  return (
    <span
      className="activity-icon"
      role="img"
      aria-label={activity.label}
      title={activity.label}
      data-state={working ? 'working' : 'idle'}
    >
      <svg viewBox="0 0 12 12" aria-hidden="true">
        {working ? (
          <>
            <circle className="activity-track" cx="6" cy="6" r="4.5" />
            <path className="activity-arc" d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" />
          </>
        ) : (
          <circle className="activity-dot" cx="6" cy="6" r="3" />
        )}
      </svg>
    </span>
  )
}

/** A press on a tab, from pointer down to pointer up. */
interface Press {
  id: string
  pointerId: number
  startX: number
  /** The order of the tabs when it started. */
  order: string
  /** Set once the press has moved far enough to be a drag. Until then, letting go is a click. */
  drag: { from: number; tabs: TabSpan[] } | null
}

/** A tab being dragged, as drawn (#183). */
interface DragView {
  id: string
  /** The order of the tabs the shifts are for. Once the order changes, they are not drawn. */
  order: string
  /** Each tab's shift along the strip, by its place in that order. */
  shifts: readonly number[]
  /** Let go and sent to the main process: it stays where it was let go until the new order arrives. */
  dropped: boolean
}

/** The tab order as one string, to tell when it changed. */
function orderOf(state: ProjectsState | null): string {
  return state?.projects.map((project) => project.id).join('\n') ?? ''
}

/**
 * The project tabs across the top, with `+` to add one. A tab can be dragged
 * along the strip into another place, or moved one place with Option+Shift+Left
 * and Right (#183). The main process keeps the order; the tabs show the order
 * it sends. More tabs than room scroll sideways, as VS Code's editor tabs do,
 * and the selected one is kept in view (#485).
 */
export function ProjectTabs({
  state,
  onOpenSettings,
  needs,
  activity
}: ProjectTabsProps): JSX.Element {
  const [removing, setRemoving] = useState<ProjectView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragView, setDragView] = useState<DragView | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const press = useRef<Press | null>(null)
  /** Set when a press became a drag, so the click that ends it does not select. */
  const dragged = useRef(false)
  /** The project whose tab gets the focus back once its new place arrives. */
  const refocus = useRef<string | null>(null)
  const tabs = useRef(new Map<string, HTMLDivElement>())
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  /** The project whose tab, moved from the keyboard, is scrolled into view once its new place arrives. */
  const revealMoved = useRef<string | null>(null)
  const { rowRef, thumb, scrolling, onScroll, onPointerEnter, reveal } = useTabScroll()

  // Once the order changed, a drag is over: let go and arrived, or a tab was
  // added or removed meanwhile, which ends it where it is. Its shifts are
  // never drawn on the new order.
  const order = orderOf(state)
  const [drawnOrder, setDrawnOrder] = useState(order)
  if (order !== drawnOrder) {
    setDrawnOrder(order)
    setDragView(null)
  }
  const shown = dragView && dragView.order === order ? dragView : null

  // The selected tab is scrolled into view, whatever selected it: a click, a
  // notification or a project just added (#485).
  const selectedId = state?.selectedProjectId ?? null
  useLayoutEffect(() => {
    if (selectedId) reveal(tabs.current.get(selectedId))
  }, [selectedId, reveal])

  // A tab moved from the keyboard is scrolled into view in its new place
  // (#485), before its button gets the focus back, so the focus does not
  // scroll the row too.
  useLayoutEffect(() => {
    const id = revealMoved.current
    revealMoved.current = null
    if (id) reveal(tabs.current.get(id))
  }, [order, reveal])

  // Moving a tab can take the focus off it, when its button is moved in the page.
  useLayoutEffect(() => {
    const id = refocus.current
    if (!id) return
    refocus.current = null
    const button = buttons.current.get(id)
    if (button && document.activeElement !== button) button.focus()
  }, [order])

  // Escape while dragging puts the tab back where it was.
  const dragging = shown !== null && !shown.dropped
  useEffect(() => {
    if (!dragging) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      press.current = null
      setDragView(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dragging])

  // A folder from the command line that opened nothing shows where a failed + does (#303).
  useEffect(() => onOpenFailed(setError), [])

  const add = async (): Promise<void> => {
    const result = await window.hecaton.request('projects.add')
    setError(result.ok ? null : result.error.message)
  }

  const remove = async (project: ProjectView): Promise<void> => {
    setRemoving(null)
    const result = await window.hecaton.request('projects.remove', { id: project.id })
    setError(result.ok ? null : result.error.message)
  }

  const select = (project: ProjectView): void => {
    // The click that ends a drag does not select.
    if (dragged.current) {
      dragged.current = false
      return
    }
    // A tab partly hidden comes wholly into view, also the one selected already.
    reveal(tabs.current.get(project.id))
    void window.hecaton.request('projects.select', { id: project.id })
  }

  /** Sends the move to the main process. The new order arrives as `projects.changed`. */
  const move = async (project: ProjectView, index: number): Promise<ProjectsState | null> => {
    if (document.activeElement === buttons.current.get(project.id)) refocus.current = project.id
    const result = await window.hecaton
      .request('projects.move', { id: project.id, index })
      .catch((error: unknown) => ({ ok: false as const, error: { message: String(error) } }))
    if (!result.ok) {
      refocus.current = null
      setError(result.error.message)
      return null
    }
    setError(null)
    return result.value
  }

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, project: ProjectView): void => {
    // A new press waits until the last drop has arrived.
    if (event.button !== 0 || press.current || shown) return
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = {
      id: project.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      order,
      drag: null
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>): void => {
    const current = press.current
    if (!current || event.pointerId !== current.pointerId || !state) return
    // The order changed under the press: it ends where it is.
    if (current.order !== order) {
      press.current = null
      return
    }
    if (!current.drag) {
      if (!startsDrag(current.startX, event.clientX)) return
      // Measured once, before anything moves.
      const spans: TabSpan[] = []
      for (const { id } of state.projects) {
        const rect = tabs.current.get(id)?.getBoundingClientRect()
        if (!rect) return
        spans.push({ left: rect.left, width: rect.width })
      }
      const from = state.projects.findIndex((project) => project.id === current.id)
      if (from === -1) return
      current.drag = { from, tabs: spans }
      dragged.current = true
    }
    const { from, tabs: spans } = current.drag
    setDragView({
      id: current.id,
      order: current.order,
      shifts: tabShifts(spans, from, current.startX, event.clientX),
      dropped: false
    })
  }

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>, project: ProjectView): void => {
    const current = press.current
    if (!current || event.pointerId !== current.pointerId) return
    press.current = null
    if (!current.drag || current.order !== order) return
    const { from, tabs: spans } = current.drag
    const to = dropIndex(spans, from, current.startX, event.clientX)
    if (to === from) {
      setDragView(null)
      return
    }
    setDragView({
      id: current.id,
      order: current.order,
      shifts: tabShifts(spans, from, current.startX, event.clientX),
      dropped: true
    })
    void move(project, to).then((next) => {
      // Nothing changed, or it failed: nothing will arrive to end the drop.
      if (next && orderOf(next) !== current.order) return
      setDragView((view) => (view?.dropped && view.order === current.order ? null : view))
    })
  }

  /** The pointer was taken away without a release: the tab goes back where it was. */
  const onPointerLost = (event: PointerEvent<HTMLButtonElement>): void => {
    const current = press.current
    if (!current || event.pointerId !== current.pointerId) return
    press.current = null
    // No click follows a cancelled press.
    dragged.current = false
    if (current.drag) setDragView(null)
  }

  const onKeyDown = async (
    event: KeyboardEvent<HTMLButtonElement>,
    project: ProjectView,
    index: number,
    count: number
  ): Promise<void> => {
    const step = moveKeyStep(event)
    if (step === null) return
    event.preventDefault()
    const to = index + step
    if (press.current || shown || to < 0 || to >= count) return
    revealMoved.current = project.id
    const next = await move(project, to)
    if (!next) {
      revealMoved.current = null
      return
    }
    const place = next.projects.findIndex((candidate) => candidate.id === project.id)
    if (place !== -1) setAnnouncement(tabPlaceText(project.name, place, next.projects.length))
  }

  return (
    <nav className="tab-bar" aria-label="Projects">
      <div
        ref={rowRef}
        className="project-tabs"
        role="tablist"
        aria-label="Projects"
        data-dragging={shown ? 'true' : undefined}
        onScroll={onScroll}
        onPointerEnter={onPointerEnter}
      >
        {state?.projects.map((project, index, all) => {
          const selected = project.id === state.selectedProjectId
          const running = activity.get(project.id)
          const shift = shown?.shifts[index] ?? 0
          return (
            <div
              key={project.id}
              ref={(element) => {
                if (element) tabs.current.set(project.id, element)
                else tabs.current.delete(project.id)
              }}
              className="project-tab"
              data-selected={selected}
              data-dragging={shown?.id === project.id ? 'true' : undefined}
              style={shift ? { transform: `translateX(${shift}px)` } : undefined}
            >
              <button
                ref={(element) => {
                  if (element) buttons.current.set(project.id, element)
                  else buttons.current.delete(project.id)
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                title={project.baseFolder}
                aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"
                onClick={() => select(project)}
                onPointerDown={(event) => onPointerDown(event, project)}
                onPointerMove={onPointerMove}
                onPointerUp={(event) => onPointerUp(event, project)}
                onPointerCancel={onPointerLost}
                onLostPointerCapture={onPointerLost}
                onKeyDown={(event) => void onKeyDown(event, project, index, all.length)}
              >
                {project.name}
                {running && running.open > 0 ? <ActivityIcon activity={running} /> : null}
                {needs.get(project.id) ? (
                  <span className="needs-count" aria-label={`${needs.get(project.id)} need you`}>
                    {needs.get(project.id)}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="project-tab-remove"
                aria-label={`Remove ${project.name}`}
                onClick={() => setRemoving(project)}
              >
                ×
              </button>
            </div>
          )
        })}
      </div>
      {/* Drawn over the strip, so it takes no room (#485). The row scrolls by keyboard focus too. */}
      {thumb ? (
        <div
          className="project-tabs-scrollbar"
          aria-hidden="true"
          data-scrolling={scrolling ? 'true' : undefined}
          style={{ left: thumb.left, width: thumb.width }}
        />
      ) : null}
      <span className="visually-hidden" role="status">
        {announcement}
      </span>
      <button
        type="button"
        className="project-add"
        aria-label="Add project"
        title="Add project"
        onClick={() => void add()}
      >
        +
      </button>
      <UsageBar />
      {state?.selectedProjectId ? (
        <button type="button" className="tab-bar-settings" onClick={onOpenSettings}>
          Settings
        </button>
      ) : null}
      {error ? (
        <span className="tab-bar-error" role="alert">
          {error}
        </span>
      ) : null}
      {removing ? (
        <ConfirmInline
          className="confirm"
          label="Remove project"
          action="Remove"
          onConfirm={() => void remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Remove {removing.name} from Hecaton? This only forgets the project. Nothing in{' '}
          {removing.baseFolder} is changed.
        </ConfirmInline>
      ) : null}
    </nav>
  )
}
