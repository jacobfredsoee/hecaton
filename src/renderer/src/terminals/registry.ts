// One xterm.js terminal per open terminal, kept outside React. A terminal keeps
// receiving output while it is hidden or not yet on screen, so showing it again
// shows its current screen.

import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { EarlyOutput, exitLine } from './early'

export interface TerminalInstance {
  id: string
  terminal: Terminal
  fit: FitAddon
  /** The element the terminal draws into. Moved into whichever view shows it. */
  element: HTMLDivElement
  opened: boolean
}

const instances = new Map<string, TerminalInstance>()
// Output for a terminal whose instance does not exist yet, with its exit line
// if it has ended (#97).
const early = new EarlyOutput()
const exitListeners = new Set<(id: string, exitCode: number) => void>()

window.hecaton.subscribe('terminal.data', ({ id, data }) => {
  const instance = instances.get(id)
  if (instance) instance.terminal.write(data)
  else early.data(id, data)
})

window.hecaton.subscribe('terminal.exit', ({ id, exitCode }) => {
  const instance = instances.get(id)
  if (instance) instance.terminal.write(exitLine(exitCode))
  else early.exit(id, exitCode)
  for (const listener of exitListeners) listener(id, exitCode)
})

/**
 * The xterm for a terminal id the main process gave, created on first use.
 * Call it right after opening a terminal, so no output is missed.
 */
export function createTerminalInstance(id: string): TerminalInstance {
  const existing = instances.get(id)
  if (existing) return existing
  const terminal = new Terminal({
    scrollback: 10_000,
    cursorBlink: true,
    fontFamily: 'Menlo, "SF Mono", ui-monospace, monospace',
    fontSize: 13,
    theme: { background: '#16181d', foreground: '#e3e5ea' }
  })
  const fit = new FitAddon()
  terminal.loadAddon(fit)

  const send = (data: string): void => {
    void window.hecaton.request('terminal.write', { id, data })
  }
  terminal.onData(send)
  terminal.onBinary(send)
  terminal.onResize(({ cols, rows }) => {
    void window.hecaton.request('terminal.resize', { id, cols, rows })
  })

  const element = document.createElement('div')
  element.className = 'terminal-surface'
  const instance: TerminalInstance = { id, terminal, fit, element, opened: false }
  instances.set(id, instance)

  for (const data of early.take(id)) terminal.write(data)
  return instance
}

export function getTerminalInstance(id: string): TerminalInstance | undefined {
  return instances.get(id)
}

export function disposeTerminalInstance(id: string): void {
  instances.get(id)?.terminal.dispose()
  instances.delete(id)
  early.drop(id)
}

/** Calls `listener` when a terminal's command ends. Returns a function that stops it. */
export function onTerminalExit(listener: (id: string, exitCode: number) => void): () => void {
  exitListeners.add(listener)
  return () => {
    exitListeners.delete(listener)
  }
}

// While a side pane is dragged, terminals do not follow their pane's size
// (#75). Each would tell its program about every pointer move. They fit once
// when the last hold is released, so the program gets one resize per drag.
let fitHolds = 0
const releaseListeners = new Set<() => void>()

/** Holds terminal fits until the returned function is called. Calling it again does nothing. */
export function holdTerminalFits(): () => void {
  fitHolds += 1
  let released = false
  return () => {
    if (released) return
    released = true
    fitHolds -= 1
    if (fitHolds === 0) for (const listener of [...releaseListeners]) listener()
  }
}

export function terminalFitsHeld(): boolean {
  return fitHolds > 0
}

/** Calls `listener` when the last hold is released. Returns a function that stops it. */
export function onTerminalFitsReleased(listener: () => void): () => void {
  releaseListeners.add(listener)
  return () => {
    releaseListeners.delete(listener)
  }
}
