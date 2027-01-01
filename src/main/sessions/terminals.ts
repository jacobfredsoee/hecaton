// The terminals that are open, by id. Each runs a command in a pseudo-terminal
// and streams its output to the window. Each keeps its latest output too, so a
// window that reloads can draw it again (#118), and knows how far that output
// already went into an xterm, so the new xterm does not answer its program's
// old queries again (#127).

import type { TerminalReplay } from '../../shared/ipc'
import type { Pty, PtyOptions, PtySpawner } from '../platform/pty'
import { OutputHistory } from './history'

export interface TerminalEvents {
  /** `offset` is where `data` starts in everything the terminal printed. */
  data(id: string, data: string, offset: number): void
  exit(id: string, exitCode: number, signal: number | null): void
}

interface OpenTerminal {
  pty: Pty
  history: OutputHistory
  /** The size the program was last given. */
  cols: number
  rows: number
}

/** How long output is gathered before it is sent to the window, in ms. */
const FLUSH_DELAY_MS = 8

export class UnknownTerminalError extends Error {
  constructor(readonly id: string) {
    super(`No open terminal ${id}`)
    this.name = 'UnknownTerminalError'
  }
}

export class TerminalManager {
  private readonly terminals = new Map<string, OpenTerminal>()
  /** Output gathered for the window, with the history it goes into. */
  private readonly pending = new Map<string, { history: OutputHistory; data: string }>()
  private readonly watchers = new Map<string, Set<(data: string) => void>>()
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private nextId = 1
  /** Set when the app quits: no terminal is opened after that, or quitting would wait for it. */
  private closed = false
  /** One for each terminal, those still opening too: resolves once its program has ended. */
  private readonly ends = new Set<Promise<void>>()

  constructor(
    private readonly spawn: PtySpawner,
    private readonly events: TerminalEvents
  ) {}

  /** Starts a command in a new terminal and returns its id. */
  async open(options: PtyOptions): Promise<string> {
    if (this.closed) throw new Error('The app is quitting, so no terminal is opened.')
    const starting = this.spawn(options)
    const end = starting.then(
      (pty) => new Promise<void>((resolve) => pty.onExit(() => resolve())),
      () => {}
    )
    this.ends.add(end)
    void end.then(() => this.ends.delete(end))
    const pty = await starting
    if (this.closed) {
      pty.kill()
      throw new Error('The app is quitting, so no terminal is opened.')
    }
    const id = `terminal-${this.nextId++}`
    const history = new OutputHistory()
    this.terminals.set(id, { pty, history, cols: options.cols, rows: options.rows })
    pty.onData((data) => {
      this.queue(id, history, data)
      for (const watcher of this.watchers.get(id) ?? []) watcher(data)
    })
    pty.onExit(({ exitCode, signal }) => {
      this.flush()
      this.terminals.delete(id)
      this.watchers.delete(id)
      // As the app quits nobody listens, and an answer to it could start a session.
      if (!this.closed) this.events.exit(id, exitCode, signal)
    })
    return id
  }

  /** Calls `listener` with everything the terminal's command prints from now on. Returns a function that stops it. */
  watch(id: string, listener: (data: string) => void): () => void {
    this.get(id)
    const watchers = this.watchers.get(id) ?? new Set()
    watchers.add(listener)
    this.watchers.set(id, watchers)
    return () => watchers.delete(listener)
  }

  write(id: string, data: string): void {
    this.get(id).pty.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    const terminal = this.get(id)
    terminal.pty.resize(cols, rows)
    terminal.cols = cols
    terminal.rows = rows
  }

  /**
   * The terminal's latest output as sent to the window so far, with its size,
   * for a new xterm (#118). Output still gathered comes as `data` after it.
   * The xterm gets all of that, so from here on, until the window's page goes,
   * the output counts as answered (#127).
   */
  replay(id: string): TerminalReplay {
    const { history, cols, rows } = this.get(id)
    return { ...history.replayIntoXterm(), cols, rows }
  }

  /**
   * The window's page starts loading, at a reload: its xterms are gone. The
   * next page's xterms answer what they get after the output the old ones had.
   */
  pageLoading(): void {
    for (const { history } of this.terminals.values()) history.xtermGone()
  }

  /** Kills the terminal's command. Its exit event follows. */
  close(id: string): void {
    this.get(id).pty.kill()
  }

  /**
   * Kills every terminal, when the app quits. No terminal is opened after
   * this. Resolves once each one's program has ended, one still opening
   * included.
   */
  async closeAll(): Promise<void> {
    this.closed = true
    for (const { pty } of this.terminals.values()) pty.kill()
    await Promise.all(this.ends)
  }

  /** Whether a terminal is open or opening. */
  get busy(): boolean {
    return this.ends.size > 0
  }

  private get(id: string): OpenTerminal {
    const terminal = this.terminals.get(id)
    if (!terminal) throw new UnknownTerminalError(id)
    return terminal
  }

  // Programs such as Claude Code redraw in many small writes. Gathering them
  // for a few milliseconds sends one message instead of hundreds.
  private queue(id: string, history: OutputHistory, data: string): void {
    this.pending.set(id, { history, data: (this.pending.get(id)?.data ?? '') + data })
    this.flushTimer ??= setTimeout(() => this.flush(), FLUSH_DELAY_MS)
  }

  // The history takes output as it goes to the window, so a replay and the
  // output sent after it meet at the replay's end.
  private flush(): void {
    clearTimeout(this.flushTimer)
    this.flushTimer = undefined
    for (const [id, { history, data }] of this.pending) {
      this.events.data(id, data, history.append(data))
    }
    this.pending.clear()
  }
}
