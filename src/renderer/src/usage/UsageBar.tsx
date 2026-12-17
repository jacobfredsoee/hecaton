import { useEffect, useState, type JSX } from 'react'
import type { UsageView, UsageWindowView } from '../../../shared/usage'

/** The usage limits, as the main process last reported them. */
function useUsage(): UsageView | null {
  const [view, setView] = useState<UsageView | null>(null)
  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('usage.changed', (next) => {
      if (current) setView(next)
    })
    void window.hecaton.request('usage.get').then((result) => {
      if (current && result.ok) setView(result.value)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return view
}

function describe(window: UsageWindowView): string {
  if (window.state === 'missing') return `${window.label}: no figure`
  if (window.state === 'reset') return `${window.label}: reset`
  return `${window.label}: ${window.percent}% used, ${window.resets}`
}

function UsageMeter({ window }: { window: UsageWindowView }): JSX.Element {
  const short = window.label === 'Current session' ? 'Session' : 'Week'
  return (
    <div
      className="usage-meter"
      role="meter"
      aria-label={describe(window)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={window.percent ?? undefined}
      title={describe(window)}
    >
      <span className="usage-label">{short}</span>
      <span className="usage-track">
        {window.percent !== null ? (
          <span className="usage-fill" style={{ width: `${window.percent}%` }} />
        ) : null}
        {/* How far through the window the clock is: ahead of it or behind it. */}
        {window.elapsed !== null ? (
          <span className="usage-tick" style={{ left: `${window.elapsed * 100}%` }} />
        ) : null}
      </span>
      <span className="usage-value">
        {window.state === 'ok' ? `${window.percent}%` : window.state === 'reset' ? 'reset' : 'none'}
      </span>
    </div>
  )
}

/** In the top bar: the subscription's session and weekly limits (docs/wiki/usage-bar.md). */
export function UsageBar(): JSX.Element | null {
  const view = useUsage()
  if (!view) return null
  return (
    <div className="usage" aria-label="Usage">
      {view.state === 'none' ? (
        <span className="usage-none">Usage shows once a session has answered.</span>
      ) : (
        <>
          {view.windows.map((window) => (
            <UsageMeter key={window.label} window={window} />
          ))}
          {view.asOf ? <span className="usage-as-of">{view.asOf}</span> : null}
        </>
      )}
    </div>
  )
}
