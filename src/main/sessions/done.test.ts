import { describe, expect, it } from 'vitest'
import { doneOrder, sameStopTimes, stopTimes, type DoneCandidate } from './done'

function agent(
  sessionId: string,
  finishedAt: number | null,
  startedAt: number | null = 0,
  name = `hecaton-app-${sessionId}`
): DoneCandidate {
  return { entry: { kind: 'agent', sessionId }, finishedAt, startedAt, name }
}

function pair(pairId: string, endedAt: number | null, createdAt = 0, name = pairId): DoneCandidate {
  return { entry: { kind: 'pair', pairId }, finishedAt: endedAt, startedAt: createdAt, name }
}

describe('doneOrder (#150, #170)', () => {
  it('mixes pairs and chats in one list, the one that finished last at the top', () => {
    expect(
      doneOrder([
        agent('chat-1', 400),
        pair('pair-1', 300),
        agent('planner-1', 100),
        pair('pair-2', 500),
        agent('chat-2', 200)
      ])
    ).toEqual([
      { kind: 'pair', pairId: 'pair-2' },
      { kind: 'agent', sessionId: 'chat-1' },
      { kind: 'pair', pairId: 'pair-1' },
      { kind: 'agent', sessionId: 'chat-2' },
      { kind: 'agent', sessionId: 'planner-1' }
    ])
  })

  it('puts one that just finished at the top', () => {
    const before = [agent('chat-1', 100), agent('chat-2', 200), pair('pair-1', 300)]
    expect(doneOrder([...before, agent('chat-3', 400)])).toEqual([
      { kind: 'agent', sessionId: 'chat-3' },
      ...doneOrder(before)
    ])
  })

  it('sorts one with no stop time by when its session started', () => {
    expect(
      doneOrder([
        agent('chat-1', 300, 10),
        // Stopped while the app was closed, or before stop times were kept.
        agent('chat-2', null, 250),
        pair('pair-1', 200),
        agent('chat-3', null, 50)
      ])
    ).toEqual([
      { kind: 'agent', sessionId: 'chat-1' },
      { kind: 'agent', sessionId: 'chat-2' },
      { kind: 'pair', pairId: 'pair-1' },
      { kind: 'agent', sessionId: 'chat-3' }
    ])
  })

  it('puts one with no time at all last', () => {
    expect(doneOrder([agent('chat-2', null, null), agent('chat-1', 5)])).toEqual([
      { kind: 'agent', sessionId: 'chat-1' },
      { kind: 'agent', sessionId: 'chat-2' }
    ])
  })

  it('breaks ties by session name, its numbers as numbers', () => {
    expect(
      doneOrder([
        agent('b', 100, 0, 'hecaton-app-chat-10'),
        pair('pair-1', 100, 0, 'hecaton-app-hecaton-4-worker'),
        agent('a', 100, 0, 'hecaton-app-chat-9'),
        // The same time from the start time as from a stop time.
        agent('c', null, 100, 'hecaton-app-chat-2'),
        agent('d', 200, 0, 'hecaton-app-chat-11')
      ])
    ).toEqual([
      { kind: 'agent', sessionId: 'd' },
      { kind: 'agent', sessionId: 'c' },
      { kind: 'agent', sessionId: 'a' },
      { kind: 'agent', sessionId: 'b' },
      { kind: 'pair', pairId: 'pair-1' }
    ])
  })

  it('keeps the same order whatever order the candidates come in', () => {
    const candidates = [
      agent('a', 100, 0, 'hecaton-app-chat-1'),
      agent('b', 100, 0, 'hecaton-app-chat-2'),
      pair('pair-1', 100, 0, 'hecaton-app-hecaton-4-worker'),
      agent('c', 300),
      agent('d', null, 200)
    ]
    const order = doneOrder(candidates)
    expect(doneOrder([...candidates].reverse())).toEqual(order)
    expect(
      doneOrder([candidates[2]!, candidates[0]!, candidates[4]!, candidates[1]!, candidates[3]!])
    ).toEqual(order)
  })

  it('lists nothing for nothing', () => {
    expect(doneOrder([])).toEqual([])
  })
})

describe('stopTimes (#150)', () => {
  const running = (id: string) => ({ id, status: 'idle' })
  const stopped = (id: string) => ({ id, status: null })

  it('keeps the time it first saw a running session listed as stopped', () => {
    const times = stopTimes(
      new Map(),
      [running('a'), running('b')],
      [stopped('a'), running('b')],
      7
    )
    expect([...times]).toEqual([['a', 7]])
    // Listed stopped again: the first time stands.
    expect([...stopTimes(times, [stopped('a')], [stopped('a')], 9)]).toEqual([['a', 7]])
  })

  it('gives no time to one that stopped while the app was closed', () => {
    // The first listing after the app starts.
    expect(stopTimes(new Map(), null, [stopped('a'), running('b')], 7).size).toBe(0)
    // Nor to one first listed already stopped.
    expect(stopTimes(new Map(), [running('b')], [stopped('a'), running('b')], 7).size).toBe(0)
  })

  it('keeps a time from before a restart of the app', () => {
    expect([...stopTimes(new Map([['a', 3]]), null, [stopped('a')], 7)]).toEqual([['a', 3]])
  })

  it('forgets the time of one that runs again, or is no longer listed', () => {
    const known = new Map([
      ['a', 3],
      ['b', 4]
    ])
    expect(stopTimes(known, [stopped('a'), stopped('b')], [running('a')], 7).size).toBe(0)
  })

  it('gives a new time when it stops again after running', () => {
    const times = stopTimes(new Map(), [running('a')], [stopped('a')], 20)
    expect([...times]).toEqual([['a', 20]])
  })
})

describe('sameStopTimes', () => {
  it('compares by session and time', () => {
    expect(sameStopTimes(new Map([['a', 1]]), new Map([['a', 1]]))).toBe(true)
    expect(sameStopTimes(new Map([['a', 1]]), new Map([['a', 2]]))).toBe(false)
    expect(sameStopTimes(new Map([['a', 1]]), new Map())).toBe(false)
  })
})
