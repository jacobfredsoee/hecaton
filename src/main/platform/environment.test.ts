import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeShell } from '../../../test/helpers/fakes'
import {
  commandEnvironment,
  parseMarkedEnvironment,
  resolveLoginEnvironment,
  startResolvingEnvironment,
  withFallbackPath
} from './environment'
import { run } from './exec'

const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
})

function fakeShell(name: 'zsh' | 'bash' | 'fish'): string {
  const shell = createFakeShell(name)
  cleanups.push(shell.cleanup)
  return shell.path
}

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'hecaton-env-'))
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const HOME = '/Users/someone'
const BASE_ENV = { PATH: '/usr/bin:/bin', HOME, LANG: 'en_US.UTF-8' }

describe('resolveLoginEnvironment', () => {
  it.each(['zsh', 'bash', 'fish'] as const)(
    'reads the environment of a %s login shell',
    async (name) => {
      const argsFile = join(tempDir(), 'args')
      const resolved = await resolveLoginEnvironment({
        shell: fakeShell(name),
        baseEnv: { ...BASE_ENV, FAKE_SHELL_ARGS_FILE: argsFile },
        homeDir: tmpdir()
      })

      expect(resolved.source).toBe('login-shell')
      expect(resolved.env['PATH']?.split(delimiter)[0]).toBe(`/fake/${name}/bin`)
      expect(resolved.env['FAKE_SHELL_NAME']).toBe(name)
      expect(resolved.env['LANG']).toBe('en_US.UTF-8')
      expect(resolved.env['ELECTRON_RUN_AS_NODE']).toBeUndefined()
      // An interactive login shell, so both the profile and rc files are read.
      expect(readFileSync(argsFile, 'utf8').split('\n').slice(0, 3)).toEqual(['-l', '-i', '-c'])
    }
  )

  it.each([
    ['fails', 'exit', /exited with code 3/],
    ['prints no environment', 'silent', /printed no environment/],
    ['hangs', 'hang', /timed out/]
  ])('falls back when the shell %s', async (_label, mode, reason) => {
    const home = tempDir()
    const resolved = await resolveLoginEnvironment({
      shell: fakeShell('zsh'),
      baseEnv: { ...BASE_ENV, FAKE_SHELL_MODE: mode },
      homeDir: home,
      timeoutMs: 500
    })
    expect(resolved.source).toBe('fallback')
    expect(resolved.reason).toMatch(reason)
    expect(resolved.env['PATH']).toBe(
      ['/opt/homebrew/bin', '/usr/local/bin', `${home}/.local/bin`, '/usr/bin', '/bin'].join(
        delimiter
      )
    )
  })

  it('keeps the environment a shell printed before it exited non-zero', async () => {
    const resolved = await resolveLoginEnvironment({
      shell: fakeShell('zsh'),
      baseEnv: { ...BASE_ENV, FAKE_SHELL_MODE: 'fail-after' },
      homeDir: tmpdir()
    })
    expect(resolved.source).toBe('login-shell')
    expect(resolved.env['FAKE_SHELL_NAME']).toBe('zsh')
  })

  it('falls back when the shell does not exist', async () => {
    const resolved = await resolveLoginEnvironment({
      shell: '/no/such/shell',
      baseEnv: BASE_ENV,
      homeDir: tmpdir()
    })
    expect(resolved).toMatchObject({
      source: 'fallback',
      reason: 'Command not found: /no/such/shell'
    })
  })

  it('does not ask a shell on Windows', async () => {
    const resolved = await resolveLoginEnvironment({ platform: 'win32', baseEnv: BASE_ENV })
    expect(resolved).toMatchObject({ source: 'fallback', env: BASE_ENV })
  })

  it('refuses an executable path it cannot quote', async () => {
    const resolved = await resolveLoginEnvironment({
      shell: fakeShell('bash'),
      baseEnv: BASE_ENV,
      nodeExecutable: "/Applications/It's.app/node"
    })
    expect(resolved.source).toBe('fallback')
  })
})

describe('parseMarkedEnvironment', () => {
  const marked = (body: string) => `__HECATON_ENV_7f3a__${body}__HECATON_ENV_7f3a__`

  it('ignores output around the markers and drops shell bookkeeping', () => {
    const env = {
      PATH: '/a:/b',
      SHLVL: '2',
      PWD: '/x',
      ELECTRON_RUN_AS_NODE: '1',
      MULTI: 'one\ntwo'
    }
    expect(parseMarkedEnvironment(`motd\n${marked(JSON.stringify(env))}\nbye`)).toEqual({
      PATH: '/a:/b',
      MULTI: 'one\ntwo'
    })
  })

  it.each([
    ['no markers', 'PATH=/usr/bin'],
    ['broken JSON', marked('{"PATH":')],
    ['no PATH', marked('{"HOME":"/h"}')],
    ['an array', marked('["PATH"]')]
  ])('returns nothing for %s', (_label, output) => {
    expect(parseMarkedEnvironment(output)).toBeUndefined()
  })
})

describe('withFallbackPath', () => {
  it('puts the usual folders first without repeating any', () => {
    const env = withFallbackPath({ PATH: '/usr/local/bin:/usr/bin', HOME }, HOME)
    expect(env['PATH']).toBe(
      ['/opt/homebrew/bin', '/usr/local/bin', `${HOME}/.local/bin`, '/usr/bin'].join(delimiter)
    )
  })
})

describe('commandEnvironment', () => {
  it('is what every command runs with once resolved at startup', async () => {
    await startResolvingEnvironment({
      shell: fakeShell('fish'),
      baseEnv: BASE_ENV,
      homeDir: tmpdir()
    })
    expect((await commandEnvironment())['FAKE_SHELL_NAME']).toBe('fish')

    const { stdout } = await run(process.execPath, [
      '-e',
      'process.stdout.write(process.env.FAKE_SHELL_NAME)'
    ])
    expect(stdout).toBe('fish')
  })
})
