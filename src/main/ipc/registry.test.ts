import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  createEventEmitter,
  createEventOutbox,
  createRequestDispatcher,
  IpcFailure,
  type DispatcherOptions,
  type RequestHandlers
} from './registry'

// A contract of its own, so these tests do not depend on the app's requests.
interface TestRequests {
  'math.double': { arg: { value: number }; result: number }
  'math.fail': { arg: { kind: 'failure' | 'error' | 'string' }; result: never }
  'math.none': { arg: undefined; result: string }
}

const TRUSTED = 'file:///app/index.html'

function setup(options: Partial<DispatcherOptions> = {}) {
  const double = vi.fn(({ value }: { value: number }) => value * 2)
  const handlers: RequestHandlers<TestRequests> = {
    'math.double': { arg: z.strictObject({ value: z.number() }), handle: double },
    'math.fail': {
      arg: z.object({ kind: z.enum(['failure', 'error', 'string']) }),
      handle: async ({ kind }) => {
        if (kind === 'failure') throw new IpcFailure('invalid-argument', 'Value out of range')
        if (kind === 'error') throw new Error('disk full')
        throw 'a bare string'
      }
    },
    'math.none': { arg: z.undefined(), handle: () => 'done' }
  }
  const onInternalError = vi.fn()
  const dispatch = createRequestDispatcher(handlers, {
    isTrustedSender: (url) => url === TRUSTED,
    onInternalError,
    ...options
  })
  return { dispatch, double, onInternalError }
}

describe('createRequestDispatcher', () => {
  it('runs the handler with the validated argument and returns its result', async () => {
    const { dispatch, double } = setup()
    const result = await dispatch({ name: 'math.double', arg: { value: 21 }, senderUrl: TRUSTED })
    expect(result).toEqual({ ok: true, value: 42 })
    expect(double).toHaveBeenCalledWith({ value: 21 })
  })

  it('handles a request without argument', async () => {
    const { dispatch } = setup()
    expect(await dispatch({ name: 'math.none', arg: undefined, senderUrl: TRUSTED })).toEqual({
      ok: true,
      value: 'done'
    })
  })

  it.each([
    ['a wrong type', { value: 'twenty' }],
    ['a missing field', {}],
    ['an extra field', { value: 1, extra: true }],
    ['no argument', undefined],
    ['a string instead of an object', 'value']
  ])('rejects %s without running the handler', async (_label, arg) => {
    const { dispatch, double } = setup()
    const result = await dispatch({ name: 'math.double', arg, senderUrl: TRUSTED })
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid-argument' } })
    expect(double).not.toHaveBeenCalled()
  })

  it('names the bad field in the message', async () => {
    const { dispatch } = setup()
    const result = await dispatch({ name: 'math.double', arg: { value: 'x' }, senderUrl: TRUSTED })
    expect(result.ok).toBe(false)
    if (!result.ok)
      expect(result.error.message).toMatch(/^Invalid argument for math\.double: value: /)
  })

  it('rejects an argument for a request that takes none', async () => {
    const { dispatch } = setup()
    const result = await dispatch({ name: 'math.none', arg: { sneaky: true }, senderUrl: TRUSTED })
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid-argument' } })
  })

  it.each([
    ['math.triple'],
    ['toString'],
    ['__proto__'],
    ['constructor'],
    [42],
    [null],
    [undefined]
  ])('rejects the unknown request %s', async (name) => {
    const { dispatch } = setup()
    const result = await dispatch({ name, arg: undefined, senderUrl: TRUSTED })
    expect(result).toMatchObject({ ok: false, error: { code: 'unknown-request' } })
  })

  it('shortens a very long unknown name in the message', async () => {
    const { dispatch } = setup()
    const result = await dispatch({ name: 'x'.repeat(10_000), arg: undefined, senderUrl: TRUSTED })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message.length).toBeLessThan(120)
  })

  it.each([['https://evil.example/'], ['file:///tmp/other.html'], [undefined]])(
    'rejects a request from %s without running the handler',
    async (senderUrl) => {
      const { dispatch, double } = setup()
      const result = await dispatch({ name: 'math.double', arg: { value: 1 }, senderUrl })
      expect(result).toMatchObject({ ok: false, error: { code: 'untrusted-sender' } })
      expect(double).not.toHaveBeenCalled()
    }
  )

  it('passes an IpcFailure through with its own code and message', async () => {
    const { dispatch, onInternalError } = setup()
    const result = await dispatch({
      name: 'math.fail',
      arg: { kind: 'failure' },
      senderUrl: TRUSTED
    })
    expect(result).toEqual({
      ok: false,
      error: { code: 'invalid-argument', message: 'Value out of range' }
    })
    expect(onInternalError).not.toHaveBeenCalled()
  })

  it('maps any other error to an internal error and reports it', async () => {
    const { dispatch, onInternalError } = setup()
    const result = await dispatch({ name: 'math.fail', arg: { kind: 'error' }, senderUrl: TRUSTED })
    expect(result).toEqual({ ok: false, error: { code: 'internal', message: 'disk full' } })
    expect(onInternalError).toHaveBeenCalledWith(expect.any(Error), 'math.fail')
  })

  it('maps a thrown non-error to plain data', async () => {
    const { dispatch } = setup()
    const result = await dispatch({
      name: 'math.fail',
      arg: { kind: 'string' },
      senderUrl: TRUSTED
    })
    expect(result).toEqual({ ok: false, error: { code: 'internal', message: 'Unexpected error' } })
  })

  it('returns errors as plain objects that survive structured cloning', async () => {
    const { dispatch } = setup()
    const result = await dispatch({ name: 'math.fail', arg: { kind: 'error' }, senderUrl: TRUSTED })
    expect(structuredClone(result)).toEqual(result)
    expect(Object.getPrototypeOf(result.ok ? null : result.error)).toBe(Object.prototype)
  })
})

describe('createEventEmitter', () => {
  it('sends the event name with its payload', () => {
    const send = vi.fn()
    const emit = createEventEmitter<{ 'pair.changed': { id: string } }>(send)
    emit('pair.changed', { id: 'p1' })
    expect(send).toHaveBeenCalledWith({ name: 'pair.changed', payload: { id: 'p1' } })
  })
})

describe('createEventOutbox', () => {
  const event = (n: number) => ({ name: 'terminal.data', payload: { id: 't1', data: `${n}` } })

  it('holds events until the page has loaded, then sends them in order (#92)', () => {
    const deliver = vi.fn()
    const outbox = createEventOutbox(deliver)
    outbox.send(event(1))
    outbox.send(event(2))
    expect(deliver).not.toHaveBeenCalled()

    outbox.release()
    outbox.send(event(3))
    expect(deliver.mock.calls.map(([message]) => message)).toEqual([event(1), event(2), event(3)])
  })

  it('holds again while the page loads again, and sends nothing twice', () => {
    const deliver = vi.fn()
    const outbox = createEventOutbox(deliver)
    outbox.release()
    outbox.send(event(1))
    outbox.hold()
    outbox.send(event(2))
    outbox.hold()
    outbox.send(event(3))
    expect(deliver.mock.calls.map(([message]) => message)).toEqual([event(1)])

    outbox.release()
    outbox.release()
    expect(deliver.mock.calls.map(([message]) => message)).toEqual([event(1), event(2), event(3)])
  })
})
