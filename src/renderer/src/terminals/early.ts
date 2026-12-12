// Output for terminals whose xterm does not exist yet. The main process holds
// its events until the window has loaded (#92), so output from a terminal
// attached at start arrives here before the window has made the terminal's
// xterm. It waits here, in order, and is written when the xterm is made. A
// terminal whose command ended meanwhile keeps its output and gets its exit
// line, so nothing it printed is lost (#97). Pure, so it is unit tested.

import type { Output } from './writer'

/** The line a terminal shows when its command has ended. */
export function exitLine(exitCode: number): string {
  return `\r\n[Process exited with code ${exitCode}]\r\n`
}

/** How many ended terminals without an xterm keep their output. The oldest goes first. */
export const MAX_ENDED = 20

export class EarlyOutput {
  private readonly output = new Map<string, Output[]>()
  /** Terminals that ended before they had an xterm, oldest first. */
  private readonly ended: string[] = []

  constructor(private readonly maxEnded = MAX_ENDED) {}

  data(id: string, output: Output): void {
    this.output.set(id, [...(this.output.get(id) ?? []), output])
  }

  /**
   * The terminal's command ended. Its output stays, with the exit line, until
   * its xterm is made. A terminal that never gets one (an agent's terminal
   * leaves the agents pane when it ends) is dropped once more have ended.
   */
  exit(id: string, exitCode: number): void {
    this.data(id, { data: exitLine(exitCode), offset: null })
    this.ended.push(id)
    while (this.ended.length > this.maxEnded) {
      const oldest = this.ended.shift()
      if (oldest !== undefined) this.output.delete(oldest)
    }
  }

  /** Everything the terminal printed so far, in order. It is no longer kept here. */
  take(id: string): Output[] {
    const chunks = this.output.get(id) ?? []
    this.drop(id)
    return chunks
  }

  drop(id: string): void {
    this.output.delete(id)
    const index = this.ended.indexOf(id)
    if (index !== -1) this.ended.splice(index, 1)
  }

  /** The terminals with output waiting, for tests. */
  get ids(): string[] {
    return [...this.output.keys()]
  }
}
