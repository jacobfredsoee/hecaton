import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PairAgentsView } from '../../../shared/agents'
import type { MergeView, TeamQuestion } from '../../../shared/pairs'
import { PairStrip } from './PairStrip'

function pair(change: Partial<PairAgentsView> = {}): PairAgentsView {
  return {
    pairId: 'pair-1',
    issueKey: 'o/app#3',
    clarify: false,
    repo: 'o/app',
    issueNumber: 3,
    title: 'Mirror figure',
    branch: 'hecaton/3-mirror-figure',
    status: 'running',
    agents: [],
    description: {
      phase: 'in review',
      label: 'in review',
      agents: [],
      questions: [],
      pullRequest: 12,
      round: { current: 1, max: 3 },
      timeline: [],
      rejected: 0
    },
    attention: null,
    merge: null,
    autoMerge: false,
    approver: 'team',
    canExplain: true,
    ...change
  }
}

function asked(change: Partial<TeamQuestion> = {}): TeamQuestion {
  return {
    agent: 'worker-1',
    role: 'worker',
    time: '2026-12-15T10:05:00Z',
    text: 'Include archived rows?',
    open: true,
    holds: true,
    state: 'with-lead',
    label: 'with the taskmaster',
    lead: 'taskmaster',
    note: null,
    ...change
  }
}

const html = (change: Partial<PairAgentsView> = {}) =>
  renderToStaticMarkup(createElement(PairStrip, { projectId: 'app', pair: pair(change) }))

describe('the pair strip (#197)', () => {
  it('has the Auto-merge switch for a team whose agents approve, or with Approved off', () => {
    for (const approver of ['team', 'nobody'] as const) {
      const markup = html({ approver })
      expect(markup).toContain('type="checkbox"')
      expect(markup).toContain('Auto-merge')
      expect(markup).not.toContain('No auto-merge')
    }
  })

  it('says why there is no auto-merge in its place when your click on Merge is the approval', () => {
    const markup = html({ approver: 'you', autoMerge: true })
    expect(markup).toContain('No auto-merge: your click on Merge is the approval.')
    expect(markup).not.toContain('type="checkbox"')
  })

  it('draws the gates it is sent, and the checks only when they were read', () => {
    const pullRequest = { number: 12, url: 'u', conflicts: 'none' as const }
    const merge: MergeView = {
      pullRequest,
      gates: [
        { name: 'conflicts', label: 'Conflicts', open: true, reason: 'No conflicts with main.' },
        { name: 'blockers', label: 'Blockers', open: false, reason: 'Blocked by #5.' }
      ]
    }
    const markup = html({ merge })
    expect(markup).toContain('Conflicts:</span> No conflicts with main.')
    expect(markup).toContain('Not ready: Blockers')
    expect(markup).not.toContain('Approved')
    expect(markup).not.toMatch(/Checks (passed|failed|running|not known)|No checks yet/)
    expect(markup).toContain('No conflicts')

    const withChecks = html({
      merge: { ...merge, pullRequest: { ...pullRequest, checks: 'failed' } }
    })
    expect(withChecks).toContain('Checks failed')
  })

  it('shows the round of a team with a review step, and none for a team without (#198)', () => {
    expect(html()).toContain('round 1 of 3')
    const alone = pair()
    const markup = html({
      approver: 'you',
      description: {
        ...alone.description,
        phase: 'waiting to merge',
        label: 'waiting for checks',
        round: null
      }
    })
    expect(markup).toContain('#3: waiting for checks')
    expect(markup).not.toContain('round')
    expect(markup).not.toContain('in review')
  })

  it('disables Merge and says why while the merge waits for the after step (#217)', () => {
    const open: MergeView = {
      pullRequest: { number: 12, url: 'u', conflicts: 'none' },
      gates: [{ name: 'approved', label: 'Approved', open: true, reason: 'Approved.' }]
    }
    const held = html({
      merge: { ...open, hold: { role: 'librarian', reason: 'Waiting for the librarian.' } }
    })
    expect(held).toMatch(/<button type="button" disabled="">Merge<\/button>/)
    expect(held).toContain('Waiting for the librarian.')
    expect(held).not.toContain('Not ready')

    const ready = html({ merge: open })
    expect(ready).toMatch(/<button type="button">Merge<\/button>/)
    expect(ready).not.toContain('Waiting for the librarian.')
  })

  it('shows a planner team its question, phase and timeline, with no pull request, round or merge (#206)', () => {
    const alone = pair()
    for (const approver of ['team', 'you'] as const) {
      const markup = html({
        clarify: true,
        approver,
        branch: null,
        description: {
          ...alone.description,
          phase: 'needs you',
          label: 'needs you',
          agents: [{ id: 'planner-1', role: 'planner', state: { kind: 'working' }, label: '' }],
          questions: [
            asked({
              agent: 'planner-1',
              role: 'planner',
              text: 'Archive or delete?',
              state: 'with-you',
              label: 'with you',
              lead: null
            })
          ],
          pullRequest: null,
          round: null,
          timeline: [{ time: '2026-12-15T10:00:00Z', agent: 'planner-1', text: 'is planning' }]
        }
      })
      expect(markup).toContain('Planner asks: Archive or delete?')
      expect(markup).toContain('#3: needs you')
      expect(markup).toContain('is planning')
      expect(markup).not.toMatch(/PR #|round|uto-merge|type="checkbox"/)
    }
  })

  describe('questions (#213)', () => {
    const team = pair()
    const withQuestions = (questions: TeamQuestion[]) =>
      html({
        description: {
          ...team.description,
          agents: [
            { id: 'worker-1', role: 'worker', state: { kind: 'working' }, label: '' },
            { id: 'reviewer-1', role: 'reviewer', state: { kind: 'working' }, label: '' },
            { id: 'taskmaster-1', role: 'taskmaster', state: { kind: 'idle' }, label: '' }
          ],
          questions
        }
      })

    it('says a question with the taskmaster at the top, and not as something that needs you', () => {
      const markup = withQuestions([asked()])
      expect(markup).toContain('Worker asked the taskmaster: Include archived rows?')
      expect(markup).not.toContain('role="alert"')
      // Also while a librarian the taskmaster asked looks it up (#220).
      const looking = withQuestions([asked({ state: 'with-librarian', label: 'with a librarian' })])
      expect(looking).toContain('Worker asked the taskmaster: Include archived rows?')
      expect(looking).not.toContain('role="alert"')
    })

    it('says a question passed to you with the note of the taskmaster, as an alert', () => {
      const markup = withQuestions([
        asked({
          state: 'passed-on',
          label: 'passed to you',
          note: { role: 'taskmaster', text: 'The issue does not say.' }
        })
      ])
      expect(markup).toMatch(
        /role="alert"><p>Worker asks: Include archived rows\?<\/p><p class="pair-question-note">Taskmaster: The issue does not say.<\/p>/
      )
    })

    it('says why a question with no answer came to you', () => {
      const markup = withQuestions([
        asked({
          state: 'with-you',
          label: 'with you',
          note: { role: null, text: 'The taskmaster did not answer.' }
        })
      ])
      expect(markup).toContain('role="alert"')
      expect(markup).toContain('>The taskmaster did not answer.<')
    })

    it('lists every question, the newest first, with where it stands and the answer in full, as text', () => {
      const markup = withQuestions([
        asked({
          agent: 'reviewer-1',
          role: 'reviewer',
          time: '2026-12-15T10:20:00Z',
          text: 'Squash <b>or</b> not?',
          open: false,
          state: 'sent-to-planning',
          label: 'sent to planning'
        }),
        asked({
          open: false,
          state: 'answered',
          label: 'answered',
          note: { role: 'taskmaster', text: 'Yes.\nSee <script>x</script> in the issue.' }
        })
      ])
      const list = markup.slice(markup.indexOf('aria-label="Questions"'))
      expect(list.indexOf('Reviewer: Squash')).toBeLessThan(list.indexOf('Worker: Include'))
      expect(list).toContain('sent to planning')
      expect(list).toContain('answered')
      expect(list).toContain('Taskmaster: Yes.\nSee &lt;script&gt;x&lt;/script&gt; in the issue.')
      expect(list).toContain('Squash &lt;b&gt;or&lt;/b&gt; not?')
      // A closed question is in the list only, never at the top.
      expect(markup).not.toContain('role="alert"')
      expect(markup).not.toContain('asked the taskmaster')
    })

    // #220: what a librarian the lead asked found, before the lead's answer.
    it('shows what a librarian found, in full and as text, before the answer', () => {
      const markup = withQuestions([
        asked({
          state: 'answered',
          label: 'answered',
          lookedUp: { role: 'librarian', text: 'Since #41: <i>the audit</i>.\n' },
          note: { role: 'taskmaster', text: 'Keep them.' }
        })
      ])
      const list = markup.slice(markup.indexOf('aria-label="Questions"'))
      expect(list).toContain(
        '<p class="pair-question-note">Librarian: Since #41: &lt;i&gt;the audit&lt;/i&gt;.\n</p><p class="pair-question-note">Taskmaster: Keep them.</p>'
      )
      expect(
        withQuestions([asked({ state: 'with-librarian', label: 'with a librarian' })])
      ).toContain('with a librarian')
    })

    it('has no Questions list for a team with no questions', () => {
      expect(withQuestions([])).not.toContain('aria-label="Questions"')
    })
  })
})
