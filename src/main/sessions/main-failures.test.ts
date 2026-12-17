import { describe, expect, it } from 'vitest'
import { pairView } from '../../../test/helpers/agents'
import type { PairAgentsView } from '../../shared/agents'
import type { PairStuck } from '../../shared/pairs'
import { mainFailures } from './main-failures'

const RUN = 'https://github.com/o/app/actions/runs/42'

function held(
  change: Partial<PairAgentsView> = {},
  stuck: Partial<PairStuck> = {},
  pullRequest: number | null = 12
): PairAgentsView {
  return pairView({
    merge: {
      pullRequest: pullRequest
        ? {
            number: pullRequest,
            url: `https://github.com/o/app/pull/${pullRequest}`,
            conflicts: 'none'
          }
        : null,
      gates: [],
      stuck: {
        gate: 'main-healthy',
        label: 'Main healthy',
        reason: 'The latest run on main failed.',
        since: 0,
        link: RUN,
        ...stuck
      }
    },
    ...change
  })
}

describe('mainFailures', () => {
  it('is empty when no team is held back by the default branch', () => {
    expect(mainFailures([])).toEqual([])
    expect(mainFailures([pairView()])).toEqual([])
    expect(mainFailures([held({}, { gate: 'approved' })])).toEqual([])
  })

  it('says a failed run once, with every team it holds back', () => {
    const failures = mainFailures([
      held(),
      held({ pairId: 'pair-2', issueNumber: 4 }, {}, 13),
      // No pull request yet: the issue is named.
      held({ pairId: 'pair-3', issueNumber: 5 }, {}, null)
    ])
    expect(failures).toEqual([
      {
        key: `o/app ${RUN}`,
        repo: 'o/app',
        reason: 'The latest run on main failed.',
        link: RUN,
        held: ['PR #12', 'PR #13', '#5']
      }
    ])
  })

  it('keeps another run, and another repo, apart, in the order they are first listed', () => {
    const failures = mainFailures([
      held(),
      held({ pairId: 'pair-2', repo: 'o/lib' }),
      held({ pairId: 'pair-3' }, { link: `${RUN}3` })
    ])
    expect(failures.map(({ key }) => key)).toEqual([
      `o/app ${RUN}`,
      `o/lib ${RUN}`,
      `o/app ${RUN}3`
    ])
  })

  it('leaves out the link when the run is not known', () => {
    const [failure] = mainFailures([held({}, { link: undefined })])
    expect(failure).toEqual({
      key: 'o/app ',
      repo: 'o/app',
      reason: 'The latest run on main failed.',
      held: ['PR #12']
    })
  })

  it('holds back only a running team', () => {
    expect(mainFailures([held({ status: 'merged' }), held({ status: 'done' })])).toEqual([])
  })
})
