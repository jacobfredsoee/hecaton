import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, fakeProgramsEnv, type FakeScenario } from '../../../test/helpers/fakes'
import { CommandError, firstLine, mergeEnvironment, run } from './exec'

let scenario: FakeScenario | undefined
afterEach(() => scenario?.cleanup())

async function failure(promise: Promise<unknown>): Promise<CommandError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason
  )
  expect(error).toBeInstanceOf(CommandError)
  return error as CommandError
}

describe('run', () => {
  it('runs a fake and returns its output', async () => {
    scenario = createFakeScenario({
      gh: [{ args: ['api', 'user'], stdout: '{"login":"octo"}', stderr: 'note' }]
    })
    const result = await run('gh', ['api', 'user'], { env: scenario.env })
    expect(result).toEqual({ code: 0, stdout: '{"login":"octo"}', stderr: 'note' })
  })

  it('passes every argument through as is, with no shell', async () => {
    scenario = createFakeScenario({ gh: [{ argsPrefix: ['issue'] }] })
    const tricky = ['issue', 'view', '"; rm -rf / #', '$(whoami)', '`id`', 'a b', '*', "it's"]
    await run('gh', tricky, { env: scenario.env })
    expect(scenario.calls()).toMatchObject([{ program: 'gh', args: tricky }])
  })

  it('runs in the given folder', async () => {
    scenario = createFakeScenario({ claude: [{ args: ['-p'] }] })
    const cwd = realpathSync(scenario.dir)
    await run('claude', ['-p'], { env: scenario.env, cwd })
    expect(scenario.calls()).toMatchObject([{ cwd }])
  })

  it('gives empty input when there is none', async () => {
    scenario = createFakeScenario({ claude: [{ args: ['agents'] }] })
    await run('claude', ['agents'], { env: scenario.env })
    expect(scenario.calls()).toMatchObject([{ stdin: '' }])
  })

  it('fails with "exited" on a non-zero exit, keeping the output', async () => {
    scenario = createFakeScenario({
      gh: [{ args: ['pr', 'view'], stdout: 'partial', stderr: 'not found', exitCode: 1 }]
    })
    const error = await failure(run('gh', ['pr', 'view'], { env: scenario.env }))
    expect(error.kind).toBe('exited')
    expect(error.details).toMatchObject({ code: 1, stdout: 'partial', stderr: 'not found' })
    expect(error.message).toBe('gh pr view exited with code 1')
  })

  it('accepts other exit codes when asked', async () => {
    scenario = createFakeScenario({
      gh: [{ args: ['pr', 'checks'], stdout: 'pending', exitCode: 8 }]
    })
    const result = await run('gh', ['pr', 'checks'], { env: scenario.env, okExitCodes: [0, 8] })
    expect(result).toEqual({ code: 8, stdout: 'pending', stderr: '' })
  })

  it('kills a command that runs past its timeout', async () => {
    scenario = createFakeScenario({ claude: [{ args: ['agents'], delayMs: 30_000 }] })
    const started = Date.now()
    const error = await failure(run('claude', ['agents'], { env: scenario.env, timeoutMs: 300 }))
    expect(error.kind).toBe('timed-out')
    expect(error.message).toBe('claude agents timed out after 300 ms')
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  it('fails with "not-found" for a command that is not installed', async () => {
    const error = await failure(run('hecaton-no-such-command', ['--version']))
    expect(error.kind).toBe('not-found')
    expect(error.message).toBe('Command not found: hecaton-no-such-command')
  })

  it('fails with "failed-to-start" when the folder does not exist', async () => {
    scenario = createFakeScenario({ gh: [{ args: ['status'] }] })
    const cwd = join(scenario.dir, 'missing')
    const error = await failure(run('gh', ['status'], { env: scenario.env, cwd }))
    expect(error.kind).toBe('failed-to-start')
    expect(error.message).toContain(`folder not found: ${cwd}`)
  })

  it('kills a command whose output passes the cap', async () => {
    scenario = createFakeScenario({ gh: [{ args: ['api'], stdout: 'x'.repeat(5_000) }] })
    const error = await failure(run('gh', ['api'], { env: scenario.env, maxOutputBytes: 1_000 }))
    expect(error.kind).toBe('output-too-large')
  })

  it('adds and removes environment variables', async () => {
    const print = [
      '-e',
      'process.stdout.write(JSON.stringify([process.env.HECATON_A, process.env.HECATON_B ?? null]))'
    ]
    const result = await run(process.execPath, print, {
      env: { HECATON_A: 'added', HECATON_B: undefined }
    })
    expect(JSON.parse(result.stdout)).toEqual(['added', null])
  })

  it('keeps multi-byte characters intact across chunks', async () => {
    // The text is made in the child: an argument this long is too long on Linux.
    const result = await run(process.execPath, [
      '-e',
      "process.stdout.write('æøå 🐙 '.repeat(20000))"
    ])
    expect(result.stdout).toBe('æøå 🐙 '.repeat(20_000))
  })

  it('fails with "failed-to-start" when the arguments are too long', async () => {
    const error = await failure(run(process.execPath, ['-e', 'x'.repeat(3 * 1024 * 1024)]))
    expect(error.kind).toBe('failed-to-start')
    expect(error.message).toContain(process.platform === 'win32' ? 'ENAMETOOLONG' : 'E2BIG')
  })
})

describe('firstLine', () => {
  it('is the first line of the output, trimmed', () => {
    expect(firstLine('\n  fatal: not a repository  \nhint: run git init\n')).toBe(
      'fatal: not a repository'
    )
  })

  it('is empty when there is no output', () => {
    expect(firstLine('')).toBe('')
    expect(firstLine(' \n\n')).toBe('')
  })
})

describe('CommandError', () => {
  it('words a command that is not found by the command alone', () => {
    const error = CommandError.notFound('gh', ['pr', 'list'])
    expect(error).toMatchObject({ kind: 'not-found', command: 'gh', args: ['pr', 'list'] })
    expect(error.message).toBe('Command not found: gh')
  })

  it('words a command that could not start by the command, its arguments and the reason', () => {
    const error = CommandError.couldNotStart('git', ['status'], 'spawn E2BIG')
    expect(error).toMatchObject({ kind: 'failed-to-start', command: 'git', args: ['status'] })
    expect(error.message).toBe('git status could not start: spawn E2BIG')
  })
})

describe('mergeEnvironment', () => {
  it('adds, replaces and removes without touching the base', () => {
    const base = { A: '1', B: '2', C: '3' }
    expect(mergeEnvironment(base, { B: 'two', C: undefined, D: '4' })).toEqual({
      A: '1',
      B: 'two',
      D: '4'
    })
    expect(base).toEqual({ A: '1', B: '2', C: '3' })
  })
})

describe('the fakes', () => {
  it('fail loudly when a test forgot a rule', async () => {
    scenario = createFakeScenario({ gh: [] })
    const error = await failure(run('gh', ['repo', 'view'], { env: scenario.env }))
    expect(error.details.code).toBe(99)
    expect(error.details.stderr).toContain('no rule for arguments ["repo","view"]')
  })

  it('run as the programs a test names, with neither on the PATH, as on Windows (#463)', async () => {
    scenario = createFakeScenario({ gh: [{ args: ['api', 'user'], stdout: 'octo' }] })
    const env = { ...scenario.env, ...fakeProgramsEnv(), PATH: '' }
    expect((await run('gh', ['api', 'user'], { env })).stdout).toBe('octo')
    expect(scenario.calls()).toMatchObject([{ program: 'gh', args: ['api', 'user'] }])
    // A failure names the command as the code ran it, not Node.
    const error = await failure(run('claude', ['agents'], { env }))
    expect(error).toMatchObject({ command: 'claude', args: ['agents'] })
    expect(error.message).toBe('claude agents exited with code 99')
  })

  it('are what `gh` and `claude` resolve to', async () => {
    scenario = createFakeScenario()
    for (const program of ['gh', 'claude']) {
      const error = await failure(run(program, ['no-such-command'], { env: scenario.env }))
      expect(error.details.stderr).toContain(`fake ${program}: no rule`)
    }
  })
})
