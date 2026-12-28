import { describe, expect, it } from 'vitest'
import { testProgram, TEST_PROGRAMS_VARIABLE } from './test-programs'

const PROGRAMS = JSON.stringify({
  claude: ['C:\\node\\node.exe', 'C:\\hecaton\\test\\fakes\\bin\\claude'],
  gh: ['C:\\node\\node.exe', 'C:\\hecaton\\test\\fakes\\bin\\gh']
})

describe('testProgram (#463)', () => {
  it('starts the program a test names for the command, its first arguments before the call', () => {
    const env = { HECATON_E2E: '1', [TEST_PROGRAMS_VARIABLE]: PROGRAMS }
    expect(testProgram('gh', ['pr', 'view', '12'], env)).toEqual({
      command: 'C:\\node\\node.exe',
      args: ['C:\\hecaton\\test\\fakes\\bin\\gh', 'pr', 'view', '12']
    })
  })

  it('leaves a command the test names nothing for, such as git, to be looked up', () => {
    const env = { HECATON_E2E: '1', [TEST_PROGRAMS_VARIABLE]: PROGRAMS }
    expect(testProgram('git', ['status'], env)).toBeUndefined()
    expect(testProgram('toString', [], env)).toBeUndefined()
  })

  it('names nothing without HECATON_E2E=1, which only tests set', () => {
    expect(testProgram('gh', [], { [TEST_PROGRAMS_VARIABLE]: PROGRAMS })).toBeUndefined()
    expect(
      testProgram('gh', [], { HECATON_E2E: '0', [TEST_PROGRAMS_VARIABLE]: PROGRAMS })
    ).toBeUndefined()
  })

  it('names nothing when no test set the variable', () => {
    expect(testProgram('gh', [], { HECATON_E2E: '1' })).toBeUndefined()
  })

  it.each(['not json', '[]', '{"gh": []}', '{"gh": "node"}', '{"gh": [1]}'])(
    'fails loudly when the variable is %j',
    (text) => {
      expect(() =>
        testProgram('gh', [], { HECATON_E2E: '1', [TEST_PROGRAMS_VARIABLE]: text })
      ).toThrow('HECATON_E2E_PROGRAMS is not a JSON object of names to commands')
    }
  )
})
