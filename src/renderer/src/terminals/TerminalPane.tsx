import { useEffect, useRef, useState, type FormEvent, type JSX, type ReactNode } from 'react'
import { useAppInfo } from '../appInfo'
import { StripFrame } from '../layout/StripFrame'
import { useStripHeight } from '../layout/useStripHeight'
import { programName } from './program-name'
import { createTerminalInstance, disposeTerminalInstance, onTerminalExit } from './registry'
import { TerminalView } from './TerminalView'

interface TerminalTab {
  id: string
  title: string
  exited: boolean
}

export interface TerminalPaneProps {
  /** Terminals the main process keeps for agents. They stay mounted, so switching is instant. */
  agentTerminalIds: string[]
  /** The agent terminal to show, if an agent is selected. */
  visibleAgentTerminalId: string | null
  /** What is shown, for the header: an agent label, or null. */
  title: string | null
  /** A selected agent that is stopped, with a way to restart it on the same conversation. */
  stopped: { label: string; restart(): void } | null
  /**
   * A selected agent that Claude Code could not start (#574), with its
   * reason when there is one, and no way to restart it: attaching does not
   * bring it back.
   */
  failed: { label: string; reason: string | null } | null
  /** The development terminal to show, if one is selected. */
  visibleDevTerminalId: string | null
  onSelectDevTerminal(id: string | null): void
  /** Shown under the terminal: the selected pair's status strip, at most its chosen height (#522). */
  strip?: ReactNode
  /**
   * The selected issue (#85), shown instead of a terminal. Terminals stay
   * mounted and keep their output meanwhile.
   */
  issue?: ReactNode
}

/** The middle pane: the selected agent's terminal, development terminals, or the selected issue. */
export function TerminalPane(props: TerminalPaneProps): JSX.Element {
  const { agentTerminalIds, title, stopped, failed, issue } = props
  const info = useAppInfo()
  const [tabs, setTabs] = useState<TerminalTab[]>([])
  const bodyRef = useRef<HTMLDivElement>(null)
  const stripLayout = useStripHeight(bodyRef)
  // While an issue is shown, no terminal is. A project can still name a development
  // terminal that was closed while another project was shown (#189): it shows nothing.
  const visibleAgentTerminalId = issue ? null : props.visibleAgentTerminalId
  const visibleDevTerminalId =
    issue || !tabs.some((tab) => tab.id === props.visibleDevTerminalId)
      ? null
      : props.visibleDevTerminalId

  useEffect(
    () =>
      onTerminalExit((id) => {
        setTabs((current) => current.map((tab) => (tab.id === id ? { ...tab, exited: true } : tab)))
      }),
    []
  )

  const opened = (id: string, tabTitle: string): void => {
    setTabs((current) => [...current, { id, title: tabTitle, exited: false }])
    props.onSelectDevTerminal(id)
  }

  const close = (tab: TerminalTab): void => {
    if (!tab.exited) void window.hecaton.request('terminal.close', { id: tab.id })
    disposeTerminalInstance(tab.id)
    const remaining = tabs.filter((other) => other.id !== tab.id)
    setTabs(remaining)
    if (props.visibleDevTerminalId === tab.id) {
      props.onSelectDevTerminal(remaining.at(-1)?.id ?? null)
    }
  }

  const nothingShown =
    !issue && !visibleAgentTerminalId && !visibleDevTerminalId && !stopped && !failed

  return (
    <section className="pane pane-terminal" aria-labelledby="terminal-heading">
      <div className="pane-header">
        <h2 id="terminal-heading" className="pane-title">
          {issue ? 'Issue' : 'Terminal'}
        </h2>
        {title && !issue ? <span className="terminal-title">{title}</span> : null}
        <div className="terminal-tabs" role="tablist" aria-label="Open terminals">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className="terminal-tab"
              data-selected={tab.id === visibleDevTerminalId}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === visibleDevTerminalId}
                onClick={() => props.onSelectDevTerminal(tab.id)}
              >
                {tab.title}
                {tab.exited ? ' (exited)' : ''}
              </button>
              <button
                type="button"
                className="terminal-tab-close"
                aria-label={`Close ${tab.title}`}
                onClick={() => close(tab)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {info?.development ? <DevTerminalOpener onOpened={opened} /> : null}
      </div>
      <div
        ref={bodyRef}
        className="terminal-body"
        data-resizing={stripLayout.resizing || undefined}
      >
        <div className="terminal-stack">
          {nothingShown ? <p className="placeholder">No session selected.</p> : null}
          {issue}
          {stopped && !issue && !visibleAgentTerminalId ? (
            <div className="terminal-stopped">
              <p>{stopped.label} is stopped. Its conversation is kept.</p>
              <button type="button" className="pane-action" onClick={stopped.restart}>
                Restart
              </button>
            </div>
          ) : null}
          {failed && !issue && !visibleAgentTerminalId ? (
            <div className="terminal-stopped">
              <p>
                {failed.label} failed. Claude Code could not start it, and it cannot be restarted.
              </p>
              {failed.reason ? <p>Claude Code: {failed.reason}</p> : null}
            </div>
          ) : null}
          {agentTerminalIds.map((id) => (
            <TerminalView key={id} id={id} visible={id === visibleAgentTerminalId} />
          ))}
          {tabs.map((tab) => (
            <TerminalView key={tab.id} id={tab.id} visible={tab.id === visibleDevTerminalId} />
          ))}
        </div>
        {/* The strip and its handle are there only under a team agent's terminal. */}
        {issue || !props.strip ? null : <StripFrame layout={stripLayout}>{props.strip}</StripFrame>}
      </div>
    </section>
  )
}

/**
 * Development only: opens a terminal on any command, to try terminals before
 * sessions exist. The command is split on spaces into an argument array. No
 * shell is involved.
 */
function DevTerminalOpener({
  onOpened
}: {
  onOpened: (id: string, title: string) => void
}): JSX.Element {
  const [commandLine, setCommandLine] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    const [command, ...args] = commandLine.trim().split(/\s+/)
    if (!command) return
    const result = await window.hecaton.request('terminal.openDev', {
      command,
      args,
      cols: 80,
      rows: 24
    })
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    // Create the terminal before anything else runs, so no output is missed.
    createTerminalInstance(result.value.id)
    setError(null)
    onOpened(result.value.id, programName(command))
  }

  return (
    <form className="dev-opener" onSubmit={(event) => void submit(event)}>
      <input
        aria-label="Command"
        placeholder="Command to run, for example: claude"
        value={commandLine}
        onChange={(event) => setCommandLine(event.target.value)}
      />
      <button type="submit">Open</button>
      {error ? (
        <span className="dev-opener-error" role="alert">
          {error}
        </span>
      ) : null}
    </form>
  )
}
