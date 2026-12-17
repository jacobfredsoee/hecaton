import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, flagValue, jsonLines, type FakeScenario } from './fakes'

let scenario: FakeScenario | undefined
afterEach(() => scenario?.cleanup())

describe('FakeScenario', () => {
  it('runs a command with its environment under the caller own', async () => {
    scenario = createFakeScenario({ gh: [{ argsPrefix: ['api'], stdout: 'fake' }] })
    const result = await scenario.run('gh', ['api', 'user'], { env: { EXTRA: '1' } })
    expect(result.stdout).toBe('fake')
    expect(scenario.calls().map((call) => call.program)).toEqual(['gh'])
  })

  it('lists the arguments of the sessions that were started, and nothing else', async () => {
    scenario = createFakeScenario({ gh: [{ argsPrefix: ['api'], stdout: '{}' }] })
    expect(scenario.starts()).toEqual([])
    const cwd = scenario.dir
    await scenario.run('claude', ['--bg', '--name', 'one', 'hi'], { cwd })
    await scenario.run('gh', ['api', 'user'], { cwd })
    await scenario.run('claude', ['--bg', '--name', 'two', 'hi'], { cwd })
    expect(scenario.starts()).toEqual([
      ['--bg', '--name', 'one', 'hi'],
      ['--bg', '--name', 'two', 'hi']
    ])
  })

  it('writes the status line the fake claude pipes to a session it starts', async () => {
    scenario = createFakeScenario()
    scenario.statusLine({ rate_limits: { five_hour: { used_percentage: 70 } } })
    const out = join(scenario.dir, 'status-line-input.json')
    const settings = JSON.stringify({ statusLine: { type: 'command', command: `cat > '${out}'` } })
    await scenario.run('claude', ['--bg', '--settings', settings, '--name', 'one', 'hi'], {
      cwd: scenario.dir
    })
    expect(JSON.parse(readFileSync(out, 'utf8'))).toMatchObject({
      rate_limits: { five_hour: { used_percentage: 70 } }
    })
  })
})

describe('flagValue', () => {
  it('is the argument after the flag', () => {
    expect(flagValue(['--bg', '--model', 'opus', 'hi'], '--model')).toBe('opus')
  })

  it('is nothing without the flag, without arguments, or when the flag ends them', () => {
    expect(flagValue(['--bg'], '--model')).toBeUndefined()
    expect(flagValue(undefined, '--model')).toBeUndefined()
    expect(flagValue(['--bg', '--model'], '--model')).toBeUndefined()
  })
})

describe('jsonLines', () => {
  it('parses each line, and is empty for a file that is not there', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hecaton-jsonl-'))
    try {
      expect(jsonLines(join(dir, 'none.jsonl'))).toEqual([])
      writeFileSync(join(dir, 'a.jsonl'), '{"a":1}\n\n{"a":2}\n')
      expect(jsonLines(join(dir, 'a.jsonl'))).toEqual([{ a: 1 }, { a: 2 }])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
