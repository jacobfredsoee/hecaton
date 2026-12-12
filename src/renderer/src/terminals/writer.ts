// Writes a terminal's output into its xterm once (#118). A new xterm first
// gets the main process's replay of what the terminal printed lately, so a
// reload of the window does not start it blank. Output that arrives as events
// meanwhile, or that waited for the xterm, overlaps the replay: the main
// process held its events while the page loaded (#92). Each piece carries its
// offset, so only what the replay did not have is written. Pure, so it is
// unit tested.

/** A piece of a terminal's output. */
export interface Output {
  data: string
  /**
   * Where `data` starts in everything the terminal printed. Null for what the
   * window adds itself, such as the exit line, which is always written.
   */
  offset: number | null
}

export class OutputWriter {
  /** Where the written output ends in everything the terminal printed. Null until the replay is in. */
  private end: number | null = null
  private readonly waiting: Output[] = []

  constructor(private readonly write: (data: string) => void) {}

  /** Output that came as an event. It waits for the replay, then only what is new is written. */
  add(output: Output): void {
    if (this.end === null) this.waiting.push(output)
    else this.writeNew(output, this.end)
  }

  /**
   * Writes the replay, then what waited for it and is new. Null when there is
   * no replay, such as for a terminal that has ended: what came as events is
   * all there is, and all of it is written. Only the first call counts.
   */
  replay(replay: { data: string; end: number } | null): void {
    if (this.end !== null) return
    this.end = 0
    if (replay) {
      if (replay.data) this.write(replay.data)
      this.end = replay.end
    }
    for (const output of this.waiting.splice(0)) this.writeNew(output, this.end)
  }

  private writeNew({ data, offset }: Output, end: number): void {
    if (offset === null) {
      this.write(data)
      return
    }
    const fresh = data.slice(Math.max(0, end - offset))
    this.end = Math.max(end, offset + data.length)
    if (fresh) this.write(fresh)
  }
}
