import type { JSX } from 'react'
import type { PairAgentsView } from '../../../shared/agents'

interface PairStripProps {
  pair: PairAgentsView
}

function clock(time: string): string {
  const date = new Date(time)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function roleOf(pair: PairAgentsView, agentId: string | null): string {
  if (agentId === null) return 'App'
  const role = pair.description.agents.find((agent) => agent.id === agentId)?.role ?? agentId
  return role.charAt(0).toUpperCase() + role.slice(1)
}

/** Under the terminal: where the selected pair stands (design section 16). */
export function PairStrip({ pair }: PairStripProps): JSX.Element {
  const { description } = pair
  return (
    <section className="pair-strip" aria-label="Pair status">
      {pair.attention ? (
        <p className="pair-question" role="alert">
          {pair.attention.message}
        </p>
      ) : null}
      {description.question ? (
        <p className="pair-question" role="alert">
          {roleOf(pair, description.question.agent)} asks: {description.question.text}
        </p>
      ) : null}
      <div className="pair-facts">
        <span className="pair-phase">
          #{pair.issueNumber}: {description.phase}
        </span>
        {description.pullRequest !== null ? (
          <a
            href={`https://github.com/${pair.repo}/pull/${description.pullRequest}`}
            target="_blank"
            rel="noreferrer"
          >
            PR #{description.pullRequest}
          </a>
        ) : null}
        <span>
          round {description.round.current} of {description.round.max}
        </span>
        {description.rejected > 0 ? (
          <span className="pair-rejected">
            {description.rejected} {description.rejected === 1 ? 'report was' : 'reports were'}{' '}
            rejected (wrong token or not allowed)
          </span>
        ) : null}
      </div>
      {description.timeline.length > 0 ? (
        <ol className="pair-timeline" aria-label="Timeline">
          {description.timeline.map((entry, index) => (
            <li key={`${entry.time}-${index}`}>
              <time dateTime={entry.time}>{clock(entry.time)}</time> {roleOf(pair, entry.agent)}{' '}
              {entry.text}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  )
}
