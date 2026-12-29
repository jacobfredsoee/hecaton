import { describe, expect, it, vi } from 'vitest'
import { SessionPoller } from './poller'
import type { SessionInfo, SessionRunner } from './runner'

function session(id: string, status: string): SessionInfo {
  return {
    id,
    name: `hecaton-app-${id}`,
    kind: 'background',
    status,
    state: 'working',
    waitingFor: null,
    failure: null,
    cwd: '/code/app',
    sessionId: `${id}-uuid`,
    startedAt: 1,
    pid: 1
  }
}

function fakeRunner(lists: (SessionInfo[] | Error)[]): SessionRunner {
  let call = 0
  return {
    list: vi.fn(async () => {
      const next = lists[Math.min(call++, lists.length - 1)]
      if (next instanceof Error) throw next
      return structuredClone(next ?? [])
    }),
    start: vi.fn(),
    stop: vi.fn(),
    remove: vi.fn(),
    conversationToResume: vi.fn(),
    logs: vi.fn(),
    attachCommand: vi.fn()
  }
}

describe('SessionPoller', () => {
  it('reports only when the list changed, whatever its order', async () => {
    const a = session('aaaaaaaa', 'busy')
    const b = session('bbbbbbbb', 'busy')
    const onChange = vi.fn()
    const poller = new SessionPoller(
      fakeRunner([
        [a, b],
        [b, a],
        [b, { ...a, status: 'idle' }]
      ]),
      { onChange }
    )
    await poller.poll()
    await poller.poll()
    await poller.poll()
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls[1]?.[0]).toMatchObject([{ status: 'idle' }, { status: 'busy' }])
  })

  it('keeps the last list and reports the error when listing fails', async () => {
    const onChange = vi.fn()
    const onError = vi.fn()
    const poller = new SessionPoller(
      fakeRunner([
        [session('aaaaaaaa', 'busy')],
        new Error('claude crashed'),
        [session('aaaaaaaa', 'busy')]
      ]),
      { failuresBeforeError: 1, onChange, onError }
    )
    await poller.poll()
    await poller.poll()
    await poller.poll()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(new Error('claude crashed'))
  })

  it('reports a failed listing only when three in a row have failed, each time with the latest error (#110)', async () => {
    const onError = vi.fn()
    const poller = new SessionPoller(
      fakeRunner([new Error('one'), new Error('two'), new Error('three'), new Error('four')]),
      { onChange: () => {}, onError }
    )
    await poller.poll()
    await poller.poll()
    expect(onError).not.toHaveBeenCalled()
    await poller.poll()
    expect(onError).toHaveBeenLastCalledWith(new Error('three'))
    await poller.poll()
    expect(onError).toHaveBeenLastCalledWith(new Error('four'))
    expect(onError).toHaveBeenCalledTimes(2)
  })

  it('counts failed listings again from zero after one works (#110)', async () => {
    const onError = vi.fn()
    const poller = new SessionPoller(
      fakeRunner([new Error('one'), new Error('two'), [], new Error('three'), new Error('four')]),
      { onChange: () => {}, onError }
    )
    for (let i = 0; i < 5; i++) await poller.poll()
    expect(onError).not.toHaveBeenCalled()
  })

  it('says when a listing worked, whether or not the list changed (#110)', async () => {
    const onListed = vi.fn()
    const onChange = vi.fn()
    const poller = new SessionPoller(fakeRunner([[], new Error('slow'), [], []]), {
      onChange,
      onListed
    })
    for (let i = 0; i < 4; i++) await poller.poll()
    expect(onListed).toHaveBeenCalledTimes(3)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('polls every interval while started, and not after stop', async () => {
    vi.useFakeTimers()
    try {
      const runner = fakeRunner([[]])
      const poller = new SessionPoller(runner, { intervalMs: 3000, onChange: () => {} })
      poller.start()
      poller.start()
      await vi.advanceTimersByTimeAsync(0)
      expect(runner.list).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(9000)
      expect(runner.list).toHaveBeenCalledTimes(4)
      poller.stop()
      await vi.advanceTimersByTimeAsync(9000)
      expect(runner.list).toHaveBeenCalledTimes(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps polling when a listener throws, and reports the error', async () => {
    vi.useFakeTimers()
    try {
      const runner = fakeRunner([[session('aaaaaaaa', 'busy')], [session('aaaaaaaa', 'idle')]])
      const onError = vi.fn()
      const poller = new SessionPoller(runner, {
        intervalMs: 1000,
        onChange: () => {
          throw new Error('listener broke')
        },
        onError
      })
      poller.start()
      await vi.advanceTimersByTimeAsync(3000)
      expect(runner.list).toHaveBeenCalledTimes(4)
      expect(onError).toHaveBeenCalledWith(new Error('listener broke'))
      poller.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('runs one loop after a quick stop and start during a slow list', async () => {
    vi.useFakeTimers()
    try {
      let release: (() => void) | undefined
      const runner = fakeRunner([[]])
      vi.mocked(runner.list).mockImplementationOnce(
        () => new Promise((done) => (release = () => done([])))
      )
      const poller = new SessionPoller(runner, { intervalMs: 1000, onChange: () => {} })
      poller.start()
      poller.stop()
      poller.start()
      release?.()
      await vi.advanceTimersByTimeAsync(0)
      const before = vi.mocked(runner.list).mock.calls.length
      await vi.advanceTimersByTimeAsync(3000)
      // One loop polls three times in 3 s; two loops would poll six times.
      expect(vi.mocked(runner.list).mock.calls.length - before).toBe(3)
      poller.stop()
    } finally {
      vi.useRealTimers()
    }
  })
})
