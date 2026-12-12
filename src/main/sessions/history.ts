// What a terminal printed lately, kept in the main process (#118). The window
// keeps a terminal's screen in its xterm, which a reload of the window throws
// away. A program that printed once and never draws again would then show a
// blank terminal, so the window asks for this replay when it makes an xterm.
// Every piece of output has an offset: where it starts in everything the
// terminal printed. The window uses it to write nothing twice. The history also
// knows how far the output already went into an xterm, whose replies to the
// program's queries in it were sent then: a new xterm must not answer them
// again (#127). Pure, so it is unit tested.

/** How many characters of a terminal's latest output are kept, at least. */
export const KEEP_CHARS = 512 * 1024

export interface Replay {
  /** The kept output, after the modes the program set in output that is no longer kept. */
  data: string
  /** Where the kept output ends in everything the terminal printed. Output from here on is new. */
  end: number
  /**
   * Where the output that already went into an xterm ends, at most `end`. That
   * xterm answered the queries in it, such as a program's device attributes
   * query when it starts, so a new xterm must not answer them again (#127).
   */
  answered: number
}

/**
 * DEC private modes a program sets once and relies on later: cursor keys (1),
 * a shown cursor (25), the alternate screen (47, 1047, 1049), mouse reports
 * (1000 to 1006, 1015, 1016) and bracketed paste (2004). Replayed when the
 * output that set them is no longer kept, so keys and pastes still reach the
 * program as it expects.
 */
const LASTING_MODES = new Set([
  1, 25, 47, 1000, 1002, 1003, 1004, 1005, 1006, 1015, 1016, 1047, 1049, 2004
])

// eslint-disable-next-line no-control-regex -- terminal escape codes
const MODE_SEQUENCE = /\x1b\[\?([\d;]+)([hl])/g

export class OutputHistory {
  /** The kept output: at least the last `keep` characters, and at most twice that. */
  private text = ''
  /** How many characters are no longer kept: where `text` starts. */
  private dropped = 0
  /** The lasting modes set in output no longer kept, in the order they last changed. */
  private readonly modes = new Map<number, boolean>()
  /** Where the output that went into an xterm ends. */
  private answered = 0
  /** Whether an xterm in the window's current page has the output, and gets all that follows. */
  private inXterm = false

  constructor(private readonly keep = KEEP_CHARS) {}

  /** Keeps `data` and returns where it starts in everything the terminal printed. */
  append(data: string): number {
    const offset = this.end
    this.text += data
    // Trimming copies the kept output, so it happens once per `keep` characters, not on every append.
    if (this.text.length > 2 * this.keep) this.trim()
    if (this.inXterm) this.answered = this.end
    return offset
  }

  /** Where everything the terminal printed so far ends. */
  get end(): number {
    return this.dropped + this.text.length
  }

  replay(): Replay {
    let modes = ''
    for (const [mode, on] of this.modes) modes += `\x1b[?${mode}${on ? 'h' : 'l'}`
    return { data: modes + this.text, end: this.end, answered: this.answered }
  }

  /**
   * The replay for a new xterm, which writes it and then all output appended
   * after it. Until the page it is in goes, everything counts as answered.
   */
  replayIntoXterm(): Replay {
    const replay = this.replay()
    this.inXterm = true
    this.answered = this.end
    return replay
  }

  /** The window's page is going, and its xterms with it. Output from now on is answered by no one yet. */
  xtermGone(): void {
    this.inXterm = false
  }

  private trim(): void {
    // Looking back half of `keep` leaves room for as much again before the next trim.
    const cut = cutPoint(this.text, this.text.length - this.keep, this.keep / 2)
    for (const match of this.text.slice(0, cut).matchAll(MODE_SEQUENCE)) {
      for (const mode of (match[1] ?? '').split(';').map(Number)) {
        if (!LASTING_MODES.has(mode)) continue
        this.modes.delete(mode)
        this.modes.set(mode, match[2] === 'h')
      }
    }
    this.text = this.text.slice(cut)
    this.dropped += cut
  }
}

/**
 * Where to cut `text` so that at least the part from `from` on is kept, and
 * the kept part starts a line or an escape sequence, never inside one. Looks
 * back at most `lookback` characters for such a start. Without one there, it
 * cuts at `from`, and then never inside a character.
 */
export function cutPoint(text: string, from: number, lookback: number): number {
  for (let index = from; index > 0 && index >= from - lookback; index--) {
    if (text[index] === '\x1b' || text[index - 1] === '\n') return index
  }
  const code = text.charCodeAt(from)
  return code >= 0xdc00 && code <= 0xdfff ? from - 1 : from
}
