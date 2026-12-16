import { useState, type JSX } from 'react'
import type { PairAgentsView } from '../../../shared/agents'
import type { MergeView, PairStuck, TeamQuestion } from '../../../shared/pairs'

interface PairStripProps {
  projectId: string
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
  return capitalized(role)
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * An open question at the top of the strip (#213): one that needs you, with
 * the lead's note or why it came to you, or one with the lead, which does
 * not. One the lead answered or sent to planning is in the Questions list
 * only. Every text is drawn as text.
 */
function OpenQuestion({
  pair,
  question
}: {
  pair: PairAgentsView
  question: TeamQuestion
}): JSX.Element | null {
  const who = roleOf(pair, question.agent)
  // With a librarian the lead asked (#220), it is still the lead's to answer.
  if (question.state === 'with-lead' || question.state === 'with-librarian') {
    return (
      <p className="pair-asked">
        {who} asked the {question.lead}: {question.text}
      </p>
    )
  }
  if (question.state !== 'with-you' && question.state !== 'passed-on') return null
  const { note } = question
  return (
    <div className="pair-question" role="alert">
      <p>
        {who} asks: {question.text}
      </p>
      {note ? (
        <p className="pair-question-note">
          {note.role ? `${capitalized(note.role)}: ` : ''}
          {note.text}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Every question the team's agents asked, the newest first (#213): when, who
 * asked, the question and where it stands, and under it the answer or the
 * lead's note in full, as plain text. The list comes from the main process.
 */
function QuestionList({ pair }: { pair: PairAgentsView }): JSX.Element {
  return (
    <ol className="pair-questions" aria-label="Questions">
      {pair.description.questions.map((question) => (
        <li
          key={`${question.agent} ${question.time}`}
          data-state={question.state}
          data-open={question.open}
        >
          <p>
            <time dateTime={question.time}>{clock(question.time)}</time>{' '}
            {roleOf(pair, question.agent)}: {question.text}{' '}
            <span className="pair-question-state">{question.label}</span>
          </p>
          {question.lookedUp ? (
            <p className="pair-question-note">
              {capitalized(question.lookedUp.role)}: {question.lookedUp.text}
            </p>
          ) : null}
          {question.note ? (
            <p className="pair-question-note">
              {question.note.role ? `${capitalized(question.note.role)}: ` : ''}
              {question.note.text}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

/** A stuck pair (#88): the gate that holds it, and since when nobody has acted on it. */
function StuckLine({ stuck }: { stuck: PairStuck }): JSX.Element {
  const since = new Date(stuck.since)
  return (
    <p className="pair-question pair-stuck-line" role="alert">
      Stuck: nobody has acted on it since{' '}
      {since.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. {stuck.label}:{' '}
      {stuck.reason}
      {stuck.gate === 'main-healthy' ? ' No agent in the team can fix it.' : null}
      {stuck.link ? (
        <>
          {' '}
          <a href={stuck.link} target="_blank" rel="noreferrer">
            Open the run
          </a>
        </>
      ) : null}
    </p>
  )
}

/**
 * Under the terminal: where the selected pair stands (design section 16). A
 * team that clarifies its issue (#206) has its question, where it stands and
 * its timeline: no pull request, round, gates, Merge or auto-merge.
 */
export function PairStrip({ projectId, pair }: PairStripProps): JSX.Element {
  const { description } = pair
  const stuck = pair.status === 'running' ? pair.merge?.stuck : undefined
  return (
    <section className="pair-strip" aria-label="Team status">
      {stuck ? <StuckLine stuck={stuck} /> : null}
      {pair.attention ? (
        <p className="pair-question" role="alert">
          {pair.attention.message}
        </p>
      ) : null}
      {description.questions
        .filter((question) => question.open)
        .map((question) => (
          <OpenQuestion
            key={`${question.agent} ${question.time}`}
            pair={pair}
            question={question}
          />
        ))}
      <div className="pair-facts">
        {/* A done pair's log is no longer read, so its own status says where it stands.
            Otherwise the same words as its agents' badges (#89). */}
        <span className="pair-phase">
          #{pair.issueNumber}: {pair.status === 'done' ? 'done' : description.label}
        </span>
        {stuck ? <span className="pair-stuck">stuck</span> : null}
        {description.pullRequest !== null ? (
          <a
            href={`https://github.com/${pair.repo}/pull/${description.pullRequest}`}
            target="_blank"
            rel="noreferrer"
          >
            PR #{description.pullRequest}
          </a>
        ) : null}
        {/* A team with no review step has no rounds (#198). */}
        {description.round ? (
          <span>
            round {description.round.current} of {description.round.max}
          </span>
        ) : null}
        {pair.clarify ? null : pair.status === 'running' && pair.approver === 'you' ? (
          // Nobody in the team gives approvals: your click on Merge is the approval (#197).
          <span className="pair-auto">No auto-merge: your click on Merge is the approval.</span>
        ) : pair.status === 'running' ? (
          <label className="pair-auto">
            <input
              type="checkbox"
              checked={pair.autoMerge}
              onChange={(event) =>
                void window.hecaton.request('pairs.setAutoMerge', {
                  projectId,
                  pairId: pair.pairId,
                  on: event.target.checked
                })
              }
            />{' '}
            Auto-merge
          </label>
        ) : null}
        {description.rejected > 0 ? (
          <span className="pair-rejected">
            {description.rejected} {description.rejected === 1 ? 'report was' : 'reports were'}{' '}
            rejected (wrong token or not allowed)
          </span>
        ) : null}
      </div>
      {pair.merge ? <MergeGates projectId={projectId} pair={pair} merge={pair.merge} /> : null}
      {description.questions.length > 0 ? <QuestionList pair={pair} /> : null}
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

const CHECKS: Record<NonNullable<NonNullable<MergeView['pullRequest']>['checks']>, string> = {
  passed: 'Checks passed',
  failed: 'Checks failed',
  running: 'Checks running',
  none: 'No checks yet',
  unknown: 'Checks not known'
}

const CONFLICTS: Record<NonNullable<MergeView['pullRequest']>['conflicts'], string> = {
  none: 'No conflicts',
  conflicting: 'Has conflicts',
  unknown: 'Conflicts not known yet'
}

/**
 * In front of a merge gate: a check mark when it passes, or a stop sign, a red
 * octagon, when it stops the merge (#130). The two differ in shape, not only in
 * colour, and each has a text alternative for screen readers.
 */
function GateIcon({ open }: { open: boolean }): JSX.Element {
  const label = open ? 'Passes' : 'Stops the merge'
  return (
    <span className="gate-icon" role="img" aria-label={label} title={label}>
      <svg viewBox="0 0 14 14" aria-hidden="true">
        {open ? (
          <path className="gate-check" d="M2.5 7.5l3 3 6-7" />
        ) : (
          <polygon
            className="gate-stop"
            points="4.31,0.5 9.69,0.5 13.5,4.31 13.5,9.69 9.69,13.5 4.31,13.5 0.5,9.69 0.5,4.31"
          />
        )}
      </svg>
    </span>
  )
}

/**
 * The pull request's checks and conflicts, the merge gates the project has on
 * with their reasons (#197), and Merge, which only works while each of them is
 * open and the merge does not wait for the after step (#217).
 */
function MergeGates({
  projectId,
  pair,
  merge
}: {
  projectId: string
  pair: PairAgentsView
  merge: MergeView
}): JSX.Element {
  const [pressed, setPressed] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const closed = merge.gates.filter((gate) => !gate.open)
  // Pressed here, or auto-merge is merging it (#89).
  const merging = pressed || merge.merging === true
  const mergeNow = async (): Promise<void> => {
    setPressed(true)
    setProblem(null)
    const result = await window.hecaton.request('pairs.merge', { projectId, pairId: pair.pairId })
    setPressed(false)
    if (!result.ok) setProblem(result.error.message)
    else if (!result.value.merged) setProblem(result.value.reason)
  }
  return (
    <div className="pair-merge">
      {pair.status === 'merged' || pair.status === 'done' ? (
        <p className="pair-merged">PR #{merge.pullRequest?.number} is merged.</p>
      ) : (
        <p className="pair-merge-action">
          <button
            type="button"
            disabled={
              closed.length > 0 || merge.hold !== undefined || merging || pair.status !== 'running'
            }
            onClick={() => void mergeNow()}
          >
            {merging ? 'Merging' : 'Merge'}
          </button>

          {closed.length > 0 ? (
            <span className="pair-merge-closed">
              Not ready: {closed.map((gate) => gate.label).join(', ')}
            </span>
          ) : null}
          {merge.hold ? <span className="pair-merge-closed">{merge.hold.reason}</span> : null}
        </p>
      )}
      {problem ? (
        <p className="pair-question" role="alert">
          {problem}
        </p>
      ) : null}
      {merge.autoMergeProblem && pair.autoMerge && pair.status === 'running' ? (
        <p className="pair-question" role="alert">
          Auto-merge did not go through, and tries again in a minute: {merge.autoMergeProblem}
        </p>
      ) : null}
      {merge.pullRequest ? (
        <p className="pair-facts">
          {/* Not read when the project has its Checks gate off (#197). */}
          {merge.pullRequest.checks !== undefined ? (
            <span>{CHECKS[merge.pullRequest.checks]}</span>
          ) : null}
          <span>{CONFLICTS[merge.pullRequest.conflicts]}</span>
        </p>
      ) : null}
      <ul className="pair-gates" aria-label="Merge gates">
        {merge.gates.map((gate) => (
          <li key={gate.name} data-open={gate.open}>
            <GateIcon open={gate.open} />
            <span className="gate-text">
              <span className="gate-label">{gate.label}:</span> {gate.reason}
              {gate.link ? (
                <>
                  {' '}
                  <a href={gate.link} target="_blank" rel="noreferrer">
                    Open the run
                  </a>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
