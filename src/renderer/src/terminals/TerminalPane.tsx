import { useEffect, useState, type FormEvent, type JSX } from 'react'
import { useAppInfo } from '../appInfo'
import { createTerminalInstance, disposeTerminalInstance, onTerminalExit } from './registry'
import { TerminalView } from './TerminalView'

interface TerminalTab {
  id: string
  title: string
  exited: boolean
}

/** The middle pane: the open terminals, one visible at a time. */
export function TerminalPane(): JSX.Element {
  const info = useAppInfo()
  const [tabs, setTabs] = useState<TerminalTab[]>([])
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(
    () =>
      onTerminalExit((id) => {
        setTabs((current) => current.map((tab) => (tab.id === id ? { ...tab, exited: true } : tab)))
      }),
    []
  )

  const opened = (id: string, title: string): void => {
    setTabs((current) => [...current, { id, title, exited: false }])
    setSelected(id)
  }

  const close = (tab: TerminalTab): void => {
    if (!tab.exited) void window.hecaton.request('terminal.close', { id: tab.id })
    disposeTerminalInstance(tab.id)
    const remaining = tabs.filter((other) => other.id !== tab.id)
    setTabs(remaining)
    if (selected === tab.id) setSelected(remaining.at(-1)?.id ?? null)
  }

  return (
    <section className="pane pane-terminal" aria-labelledby="terminal-heading">
      <div className="pane-header">
        <h2 id="terminal-heading" className="pane-title">
          Terminal
        </h2>
        <div className="terminal-tabs" role="tablist" aria-label="Open terminals">
          {tabs.map((tab) => (
            <div key={tab.id} className="terminal-tab" data-selected={tab.id === selected}>
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === selected}
                onClick={() => setSelected(tab.id)}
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
      <div className="terminal-stack">
        {tabs.length === 0 ? <p className="placeholder">No session selected.</p> : null}
        {tabs.map((tab) => (
          <TerminalView key={tab.id} id={tab.id} visible={tab.id === selected} />
        ))}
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
    onOpened(result.value.id, command.split('/').at(-1) ?? command)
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
