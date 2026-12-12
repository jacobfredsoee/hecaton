import { describe, expect, it } from 'vitest'
import { chooseModel } from './model'

describe('chooseModel', () => {
  it('takes the choice for this agent first, then the project, then the role file', () => {
    const all = { agent: 'haiku', project: 'opus', roleFile: 'sonnet' }
    expect(chooseModel(all)).toBe('haiku')
    expect(chooseModel({ ...all, agent: null })).toBe('opus')
    expect(chooseModel({ ...all, agent: null, project: null })).toBe('sonnet')
  })

  it('gives your Claude Code default when nothing chooses one', () => {
    expect(chooseModel({})).toBeNull()
    expect(chooseModel({ agent: '', project: '  ', roleFile: null })).toBeNull()
  })

  it('skips an empty choice rather than letting it win', () => {
    expect(chooseModel({ agent: ' ', project: 'claude-opus-5-5' })).toBe('claude-opus-5-5')
  })
})
