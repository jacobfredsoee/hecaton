// The terminals that are open, by id. Each runs a command in a pseudo-terminal
// and streams its output to the window. Sessions will use these to show
// `claude attach`; until then the development opener does.

import type { Pty, PtyOptions, PtySpawner } from '../platform/pty'

export interface TerminalEvents {
  data(id: string, data: string): void
  exit(id: string, exitCode: number, signal: number | null): void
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
  private readonly terminals = new Map<string, Pty>()
  private readonly pending = new Map<string, string>()
  private readonly watchers = new Map<string, Set<(data: string) => void>>()
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private nextId = 1
  /** Set when the app quits: no terminal is opened after that, or quitting would wait for it. */
  private closed = false

  constructor(
    private readonly spawn: PtySpawner,
    private readonly events: TerminalEvents
  ) {}

  /** Starts a command in a new terminal and returns its id. */
  async open(options: PtyOptions): Promise<string> {
    if (this.closed) throw new Error('The app is quitting, so no terminal is opened.')
    const pty = await this.spawn(options)
    if (this.closed) {
      pty.kill()
      throw new Error('The app is quitting, so no terminal is opened.')
    }
    const id = `terminal-${this.nextId++}`
    this.terminals.set(id, pty)
    pty.onData((data) => {
      this.queue(id, data)
      for (const watcher of this.watchers.get(id) ?? []) watcher(data)
    })
    pty.onExit(({ exitCode, signal }) => {
      this.flush()
      this.terminals.delete(id)
      this.watchers.delete(id)
      this.events.exit(id, exitCode, signal)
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
    this.get(id).write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    this.get(id).resize(cols, rows)
  }

  /** Kills the terminal's command. Its exit event follows. */
  close(id: string): void {
    this.get(id).kill()
  }

  /** Kills every terminal, when the app quits. No terminal is opened after this. */
  closeAll(): void {
    this.closed = true
    for (const pty of this.terminals.values()) pty.kill()
  }

  get openIds(): string[] {
    return [...this.terminals.keys()]
  }

  private get(id: string): Pty {
    const pty = this.terminals.get(id)
    if (!pty) throw new UnknownTerminalError(id)
    return pty
  }

  // Programs such as Claude Code redraw in many small writes. Gathering them
  // for a few milliseconds sends one message instead of hundreds.
  private queue(id: string, data: string): void {
    this.pending.set(id, (this.pending.get(id) ?? '') + data)
    this.flushTimer ??= setTimeout(() => this.flush(), FLUSH_DELAY_MS)
  }

  private flush(): void {
    clearTimeout(this.flushTimer)
    this.flushTimer = undefined
    for (const [id, data] of this.pending) this.events.data(id, data)
    this.pending.clear()
  }
}
