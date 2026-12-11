import { describe, expect, it, vi } from 'vitest'
import { FakeForge } from '../../../test/helpers/fake-forge'
import { ForgeError, type PullRequestInfo } from './forge'
import { PullRequestWatcher } from './pull-request-watcher'

const repo = { owner: 'o', name: 'app' }
const key = { repo, number: 7 }

function pr(change: Partial<PullRequestInfo> = {}): PullRequestInfo {
  return {
    number: 7,
    state: 'open',
    headBranch: 'hecaton/3-x',
    headSha: 'aaa1111',
    draft: false,
    conflicts: 'none',
    url: 'https://github.com/o/app/pull/7',
    ...change
  }
}

function setup() {
  const forge = new FakeForge()
  forge.pullRequestInfo.set('o/app', [pr()])
  const onChange = vi.fn()
  const onError = vi.fn()
  const watcher = new PullRequestWatcher({ forge, onChange, onError, intervalMs: 20_000 })
  return { forge, onChange, onError, watcher }
}

describe('PullRequestWatcher', () => {
  it('reads a pull request when watched, with its checks and reviews', async () => {
    const { forge, onChange, watcher } = setup()
    forge.reviews.set('o/app#7', [
      { author: 'hansi-bot', state: 'APPROVED', commit: 'aaa1111', submittedAt: 't' }
    ])
    await watcher.watch(key)
    const state = watcher.state(key)
    expect(state).toMatchObject({
      pullRequest: { headSha: 'aaa1111' },
      checks: { summary: 'none' },
      reviews: [{ author: 'hansi-bot' }]
    })
    expect(onChange).toHaveBeenCalledWith(key, state)
  })

  it('reports only changes', async () => {
    const { forge, onChange, watcher } = setup()
    await watcher.watch(key)
    await watcher.refresh(key)
    expect(onChange).toHaveBeenCalledTimes(1)
    forge.pullRequestInfo.set('o/app', [pr({ headSha: 'bbb2222' })])
    await watcher.refresh(key)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(watcher.state(key)?.pullRequest.headSha).toBe('bbb2222')
  })

  it('never reads the same pull request twice at once', async () => {
    const { forge, watcher } = setup()
    let open: () => void = () => {}
    forge.gate = new Promise((done) => (open = done))
    const reads = [watcher.watch(key), watcher.refresh(key), watcher.refresh(key)]
    open()
    await Promise.all(reads)
    expect(forge.calls.filter((call) => call.startsWith('getPullRequest'))).toHaveLength(1)
  })

  it('refreshes every watched pull request about every 20 seconds, until stopped', async () => {
    vi.useFakeTimers()
    try {
      const { forge, watcher } = setup()
      await watcher.watch(key)
      watcher.start()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(forge.calls.filter((call) => call.startsWith('getPullRequest'))).toHaveLength(4)
      watcher.stop()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(forge.calls.filter((call) => call.startsWith('getPullRequest'))).toHaveLength(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops reading a pull request that is unwatched, and keeps the last state on an error', async () => {
    const { forge, onError, watcher } = setup()
    await watcher.watch(key)
    forge.failures.set('o/app', new ForgeError('network', 'offline'))
    await watcher.refresh(key)
    expect(onError).toHaveBeenCalledWith(key, expect.any(ForgeError))
    expect(watcher.state(key)?.pullRequest.headSha).toBe('aaa1111')

    watcher.unwatch(key)
    expect(watcher.state(key)).toBeNull()
    await watcher.refresh(key)
    expect(onError).toHaveBeenCalledTimes(1)
  })
})
