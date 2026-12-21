// One xterm.js terminal per open terminal, kept outside React. A terminal keeps
// receiving output while it is hidden or not yet on screen, so showing it again
// shows its current screen. A new xterm starts with the main process's replay
// of the terminal's latest output, so after a reload of the window it shows
// what the program drew, not a blank screen (#118). xterm answers queries in
// what it writes, such as a program's device attributes query, and an earlier
// xterm already answered those in the replay up to where it had the output:
// those replies are dropped, so the program does not read stale replies as
// keys (#127). Keys go to the program as xterm sends them, except Shift+Enter,
// which sends a new line instead of a carriage return (#147, keys.ts). Each
// xterm takes the light or dark terminal theme as the window is light or dark,
// and every open one switches at once when that changes (#157). A terminal
// shown again gets its scrollbar brought up to date (#188, syncScrollbar),
// once xterm's renderer runs again (#500, whenRendererRuns). A click on a link
// a program prints opens it in the system browser, as the window's other links
// do (#513, openLink).

import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { terminalTheme } from '../theme/terminal'
import { EarlyOutput, exitLine } from './early'
import { terminalKeyAction } from './keys'
import { OutputWriter } from './writer'

export interface TerminalInstance {
  terminal: Terminal
  fit: FitAddon
  /** The element the terminal draws into. Moved into whichever view shows it. */
  element: HTMLDivElement
  opened: boolean
  /** Writes the replay and then live output into the terminal, nothing twice. */
  writer: OutputWriter
}

const instances = new Map<string, TerminalInstance>()
// Output for a terminal whose instance does not exist yet, with its exit line
// if it has ended (#97).
const early = new EarlyOutput()
const exitListeners = new Set<(id: string) => void>()

window.hecaton.subscribe('terminal.data', ({ id, data, offset }) => {
  const instance = instances.get(id)
  if (instance) instance.writer.add({ data, offset })
  else early.data(id, { data, offset })
})

// Light or dark, as the main process set the window (#157). Switching changes
// only the colours: the terminal, its program and its scrollback stay.
const lightScheme = window.matchMedia('(prefers-color-scheme: light)')
lightScheme.addEventListener('change', () => {
  const theme = terminalTheme(lightScheme.matches)
  for (const instance of instances.values()) instance.terminal.options.theme = theme
})

window.hecaton.subscribe('terminal.exit', ({ id, exitCode }) => {
  const instance = instances.get(id)
  if (instance) instance.writer.add({ data: exitLine(exitCode), offset: null })
  else early.exit(id, exitCode)
  for (const listener of exitListeners) listener(id)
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
    theme: terminalTheme(lightScheme.matches),
    linkHandler: { activate: (_event, uri) => openLink(uri) }
  })
  const fit = new FitAddon()
  terminal.loadAddon(fit)

  // True while xterm parses output an earlier xterm already answered.
  let dropReplies = false
  const send = (data: string): void => {
    if (dropReplies) return
    void window.hecaton.request('terminal.write', { id, data })
  }
  terminal.onData(send)
  terminal.onBinary(send)
  // Shift+Enter starts a new line instead of sending (#147).
  terminal.attachCustomKeyEventHandler((event) => {
    const action = terminalKeyAction(event)
    if (action.kind === 'xterm') return true
    // As xterm does with a key it sends: no keypress follows, so no carriage
    // return either, and the key goes no further in the page.
    event.preventDefault()
    event.stopPropagation()
    // Through onData, so it is sent like any other key.
    if (action.kind === 'send') terminal.input(action.data, true)
    return false
  })
  terminal.onResize(({ cols, rows }) => {
    void window.hecaton.request('terminal.resize', { id, cols, rows })
  })

  const element = document.createElement('div')
  element.className = 'terminal-surface'
  const writer = new OutputWriter((data, answered) => {
    if (!answered) {
      terminal.write(data)
      return
    }
    // xterm parses its writes in order, each one whole, and calls a write's
    // callback right after parsing it. Its replies come during the parse, so
    // these callbacks drop exactly the replies to `data`, and keys typed just
    // before or after still reach the program.
    terminal.write('', () => {
      dropReplies = true
    })
    terminal.write(data, () => {
      dropReplies = false
    })
  })
  const instance: TerminalInstance = { terminal, fit, element, opened: false, writer }
  instances.set(id, instance)

  for (const output of early.take(id)) writer.add(output)
  void window.hecaton.request('terminal.replay', { id }).then((result) => {
    if (instances.get(id) !== instance) return
    if (!result.ok) {
      // No replay, as for a terminal that has ended: what came as events is all there is.
      writer.replay(null)
      return
    }
    // A terminal on screen has its pane's size already. One that is not
    // takes its program's size, so the replay draws as the program drew it.
    const { cols, rows } = result.value
    if (element.offsetWidth === 0) terminal.resize(cols, rows)
    writer.replay(result.value)
  })
  return instance
}

/**
 * Opens a link a program printed, such as a pull request Claude Code prints as
 * an OSC 8 link, the way the window's other links go (#513): the main process
 * gets it as a new window, opens it in the system browser if it is http or
 * https, and denies the window. A click opens it without asking.
 *
 * xterm's own default asks with `confirm()`, then opens an empty window to set
 * the link on, which the main process refuses as `about:blank`.
 */
function openLink(uri: string): void {
  window.open(uri, '_blank', 'noopener')
}

export function getTerminalInstance(id: string): TerminalInstance | undefined {
  return instances.get(id)
}

/** The part of xterm 6.0.0's scrollbar (its `Viewport`) that `syncScrollbar` uses. */
interface XtermViewport {
  _latestYDisp?: number
  queueSync(): void
}

/**
 * Brings a terminal's scrollbar up to date on the next frame: its height from
 * the screen, its length from the buffer, and its thumb on the line the view
 * shows. The view does not move. Call it when the terminal is on screen again,
 * once xterm's renderer runs (`whenRendererRuns`).
 *
 * A workaround for xterm 6.0.0 (#188). xterm pauses the renderer of a terminal
 * that is off screen, and a resize it gets meanwhile reaches the renderer only
 * later. The scrollbar takes the screen's height from the renderer whenever the
 * buffer scrolls or resizes, and nothing updates it once the renderer has
 * caught up. So a terminal resized while hidden, such as a new xterm sized for
 * its replay, kept a scrollbar for another height: its thumb stayed at the top
 * and dragging it did not scroll. xterm has no public way to sync the
 * scrollbar, so this reaches into it, and does nothing if that changes.
 */
export function syncScrollbar(terminal: Terminal): void {
  const core = (terminal as unknown as { _core?: { _viewport?: Partial<XtermViewport> } })._core
  const viewport = core?._viewport
  if (!viewport || typeof viewport.queueSync !== 'function') return
  // The sync puts the thumb on the view's line only when it has no line of its
  // own to keep, as it does after a scroll it made itself.
  viewport._latestYDisp = undefined
  viewport.queueSync()
}

/** The part of xterm 6.0.0's renderer (its `RenderService`) that `whenRendererRuns` uses. */
interface XtermRenderService {
  _isPaused?: boolean
}

/**
 * Calls `callback` once xterm's renderer runs: at once if it does, or else
 * when xterm first draws the terminal after it has seen it on screen again.
 * Returns a function that cancels the call if it has not been made yet.
 *
 * xterm pauses the renderer of a terminal that is off screen, and resumes it
 * once an intersection observer of its own sees the terminal. On a busy Mac
 * that can be a frame or more after the app's view saw it (#500). A resize
 * before then reaches the renderer late, so xterm's scrollbar meanwhile works
 * from the old height: it can scroll the view, and keeps that height (#188).
 * xterm has no public way to tell whether its renderer is paused, so this
 * reaches into it, and calls at once if that changes.
 */
export function whenRendererRuns(terminal: Terminal, callback: () => void): () => void {
  const core = (terminal as unknown as { _core?: { _renderService?: XtermRenderService } })._core
  if (core?._renderService?._isPaused !== true) {
    callback()
    return () => {}
  }
  const drawn = terminal.onRender(() => {
    drawn.dispose()
    // Once xterm has finished drawing this frame. xterm takes a frame asked
    // for in the middle of drawing for a redraw, and does not tell its
    // listeners, such as its links, that the view changed.
    queueMicrotask(callback)
  })
  // A paused renderer draws on resuming only what changed meanwhile: this
  // makes it draw the terminal whatever happened.
  terminal.refresh(0, terminal.rows - 1)
  return () => drawn.dispose()
}

export function disposeTerminalInstance(id: string): void {
  instances.get(id)?.terminal.dispose()
  instances.delete(id)
  early.drop(id)
}

/** Calls `listener` when a terminal's command ends. Returns a function that stops it. */
export function onTerminalExit(listener: (id: string) => void): () => void {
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
