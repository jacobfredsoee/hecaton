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
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private nextId = 1

  constructor(
    private readonly spawn: PtySpawner,
    private readonly events: TerminalEvents
  ) {}

  /** Starts a command in a new terminal and returns its id. */
  async open(options: PtyOptions): Promise<string> {
    const pty = await this.spawn(options)
    const id = `terminal-${this.nextId++}`
    this.terminals.set(id, pty)
    pty.onData((data) => this.queue(id, data))
    pty.onExit(({ exitCode, signal }) => {
      this.flush()
      this.terminals.delete(id)
      this.events.exit(id, exitCode, signal)
    })
    return id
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

  /** Kills every terminal, when the app quits. */
  closeAll(): void {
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
