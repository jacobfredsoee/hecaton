import { Component, createRef, type JSX, type ReactNode } from 'react'
import { keptScrollTop, type Place } from './keepPlace'

/** The rows of Done's list. */
function rowsOf(area: HTMLElement): Element[] {
  return [...area.querySelectorAll(':scope > ul > li')]
}

/** Done's rows in view, from the top: under its "Done (N)" line, which stays at the top. */
function placeOf(area: HTMLElement): Place<Element> {
  const top = area.querySelector(':scope > summary')?.getBoundingClientRect().bottom ?? 0
  const bottom = area.getBoundingClientRect().bottom
  return {
    scrollTop: area.scrollTop,
    rows: rowsOf(area).flatMap((row) => {
      const box = row.getBoundingClientRect()
      return box.bottom > top && box.top < bottom ? [{ row, top: box.top }] : []
    })
  }
}

/**
 * Done's area, open or closed, with its "Done (N)" line. While it is scrolled
 * down, the rows in view stay where they are on screen as the list changes
 * (#170): one that finishes comes in on top out of sight, and what runs above
 * can grow or shrink. At its top, what comes in on top shows. A class,
 * because React only lets a class see the page just before it changes it.
 */
export class DoneArea extends Component<{ count: number; children: ReactNode }> {
  private readonly area = createRef<HTMLDetailsElement>()

  override getSnapshotBeforeUpdate(): Place<Element> | null {
    const area = this.area.current
    return area?.open && area.scrollTop > 0 ? placeOf(area) : null
  }

  override componentDidUpdate(
    _props: unknown,
    _state: unknown,
    before: Place<Element> | null
  ): void {
    const area = this.area.current
    if (!area || !before) return
    const tops = new Map(rowsOf(area).map((row) => [row, row.getBoundingClientRect().top]))
    const scrollTop = keptScrollTop(before, { scrollTop: area.scrollTop, tops })
    if (scrollTop !== null) area.scrollTop = scrollTop
  }

  override render(): JSX.Element {
    return (
      <details ref={this.area} className="agents-done">
        <summary>Done ({this.props.count})</summary>
        <ul className="agent-list" aria-label="Done">
          {this.props.children}
        </ul>
      </details>
    )
  }
}
