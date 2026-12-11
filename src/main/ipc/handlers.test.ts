import { describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'
import { createRequestDispatcher } from './registry'

const appInfo = { name: 'Hecaton', version: '1.2.3' }
const dispatch = createRequestDispatcher(createHandlers({ appInfo }), {
  isTrustedSender: () => true
})

describe('app.getInfo', () => {
  it('returns the app name and version', async () => {
    expect(await dispatch({ name: 'app.getInfo', arg: undefined, senderUrl: 'file:///x' })).toEqual(
      {
        ok: true,
        value: appInfo
      }
    )
  })

  it('rejects an argument', async () => {
    const result = await dispatch({ name: 'app.getInfo', arg: 'please', senderUrl: 'file:///x' })
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid-argument' } })
  })
})
