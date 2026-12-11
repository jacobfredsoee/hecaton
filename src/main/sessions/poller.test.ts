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
      { onChange, onError }
    )
    await poller.poll()
    await poller.poll()
    await poller.poll()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(new Error('claude crashed'))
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
})
