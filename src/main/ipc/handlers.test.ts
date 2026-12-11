import { describe, expect, it } from 'vitest'
import { fakePtySpawner } from '../../../test/helpers/fake-pty'
import { CommandError } from '../platform/exec'
import type { PtySpawner } from '../platform/pty'
import { TerminalManager } from '../sessions/terminals'
import { createHandlers } from './handlers'
import { createRequestDispatcher } from './registry'

const appInfo = { name: 'Hecaton', version: '1.2.3', development: true }
const environment = { source: 'login-shell' as const, shell: '/bin/zsh' }

function setup(options: { development?: boolean; spawn?: PtySpawner } = {}) {
  const fake = fakePtySpawner()
  const terminals = new TerminalManager(options.spawn ?? fake.spawn, {
    data: () => {},
    exit: () => {}
  })
  const handlers = createHandlers({
    appInfo: { ...appInfo, development: options.development ?? true },
    environmentStatus: async () => environment,
    terminals,
    homeDir: '/Users/someone'
  })
  const dispatch = createRequestDispatcher(handlers, { isTrustedSender: () => true })
  const request = (name: string, arg?: unknown) => dispatch({ name, arg, senderUrl: 'file:///x' })
  return { request, started: fake.started }
}

describe('app.getInfo', () => {
  it('returns the app name, version and whether this is development', async () => {
    expect(await setup().request('app.getInfo')).toEqual({ ok: true, value: appInfo })
  })

  it('rejects an argument', async () => {
    expect(await setup().request('app.getInfo', 'please')).toMatchObject({
      ok: false,
      error: { code: 'invalid-argument' }
    })
  })
})

describe('app.getEnvironment', () => {
  it('returns where the command environment came from', async () => {
    expect(await setup().request('app.getEnvironment')).toEqual({ ok: true, value: environment })
  })
})

describe('terminal requests', () => {
  const open = { command: 'claude', args: [], cols: 80, rows: 24 }

  it('opens a development terminal in the home folder by default', async () => {
    const { request, started } = setup()
    expect(await request('terminal.openDev', open)).toEqual({
      ok: true,
      value: { id: 'terminal-1' }
    })
    expect(started[0]?.options).toMatchObject({ command: 'claude', cwd: '/Users/someone' })
  })

  it('refuses a development terminal in a packaged app', async () => {
    const { request, started } = setup({ development: false })
    expect(await request('terminal.openDev', open)).toMatchObject({
      ok: false,
      error: { code: 'not-available' }
    })
    expect(started).toEqual([])
  })

  it('reports a command that is not installed', async () => {
    const { request } = setup({
      spawn: async () => {
        throw new CommandError('not-found', 'nope', [], 'Command not found: nope')
      }
    })
    expect(await request('terminal.openDev', { ...open, command: 'nope' })).toEqual({
      ok: false,
      error: { code: 'not-found', message: 'Command not found: nope' }
    })
  })

  it('writes, resizes and closes, and returns null', async () => {
    const { request, started } = setup()
    await request('terminal.openDev', open)
    expect(await request('terminal.write', { id: 'terminal-1', data: 'hi' })).toEqual({
      ok: true,
      value: null
    })
    await request('terminal.resize', { id: 'terminal-1', cols: 100, rows: 30 })
    await request('terminal.close', { id: 'terminal-1' })
    expect(started[0]).toMatchObject({ written: ['hi'], sizes: [[100, 30]], killed: true })
  })

  it('answers an unknown terminal with not-found', async () => {
    expect(await setup().request('terminal.write', { id: 'terminal-7', data: 'x' })).toEqual({
      ok: false,
      error: { code: 'not-found', message: 'No open terminal terminal-7' }
    })
  })

  it.each([
    ['a zero size', 'terminal.resize', { id: 'terminal-1', cols: 0, rows: 24 }],
    ['a fractional size', 'terminal.resize', { id: 'terminal-1', cols: 80.5, rows: 24 }],
    ['a made-up id', 'terminal.write', { id: '../etc', data: 'x' }],
    ['an empty command', 'terminal.openDev', { ...open, command: '' }],
    ['args as a string', 'terminal.openDev', { ...open, args: '-p hi' }],
    ['an extra field', 'terminal.close', { id: 'terminal-1', force: true }]
  ])('rejects %s', async (_label, name, arg) => {
    expect(await setup().request(name, arg)).toMatchObject({
      ok: false,
      error: { code: 'invalid-argument' }
    })
  })
})
