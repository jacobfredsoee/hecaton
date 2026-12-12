import { describe, expect, it } from 'vitest'
import { agentChoice, agentChoices, withAgentChoice } from './agent-choices'

const DEFAULT = { model: null, effort: null }

describe('the agent bar choices (#113)', () => {
  it('are Default and Default when nothing is saved', () => {
    expect(agentChoice({}, 'general')).toEqual(DEFAULT)
    expect(agentChoices({})).toEqual({ general: DEFAULT })
  })

  it('are saved per agent type', () => {
    let stored = withAgentChoice({}, 'general', { model: 'opus', effort: 'high' })
    expect(stored).toEqual({ general: { model: 'opus', effort: 'high' } })
    expect(agentChoice(stored, 'general')).toEqual({ model: 'opus', effort: 'high' })
    // Another type has its own, Default until it is saved.
    expect(agentChoice(stored, 'worker')).toEqual(DEFAULT)

    stored = { ...stored, worker: { model: 'sonnet' } }
    expect(agentChoice(stored, 'worker')).toEqual({ model: 'sonnet', effort: null })
    expect(agentChoice(stored, 'general')).toEqual({ model: 'opus', effort: 'high' })
  })

  it('are kept per project, since each project keeps its own stored choices', () => {
    const one = withAgentChoice({}, 'general', { model: 'opus', effort: null })
    const two = withAgentChoice({}, 'general', { model: null, effort: 'low' })
    expect(agentChoice(one, 'general')).toEqual({ model: 'opus', effort: null })
    expect(agentChoice(two, 'general')).toEqual({ model: null, effort: 'low' })
  })

  it('leave Default out, and drop a type back on Default and Default', () => {
    const stored = withAgentChoice({}, 'general', { model: null, effort: 'max' })
    expect(stored).toEqual({ general: { effort: 'max' } })
    expect(withAgentChoice(stored, 'general', DEFAULT)).toEqual({})
  })

  it('keep the other types when one changes, also ones this version does not know', () => {
    const stored = { worker: { effort: 'max' }, general: { model: 'opus' } }
    expect(withAgentChoice(stored, 'general', { model: 'haiku', effort: null })).toEqual({
      worker: { effort: 'max' },
      general: { model: 'haiku' }
    })
    expect(stored).toEqual({ worker: { effort: 'max' }, general: { model: 'opus' } })
  })

  it.each([
    ['not one of the five levels', 'huge'],
    ['a level in capitals', 'HIGH'],
    ['a number', 3],
    ['empty', '']
  ])('read a stored effort that is %s as Default', (_, effort) => {
    expect(agentChoice({ general: { model: 'opus', effort } }, 'general')).toEqual({
      model: 'opus',
      effort: null
    })
  })

  it.each([
    ['not a model name', 'Opus 5'],
    ['a number', 5],
    ['empty', '']
  ])('read a stored model that is %s as Default', (_, model) => {
    expect(agentChoice({ general: { model, effort: 'low' } }, 'general')).toEqual({
      model: null,
      effort: 'low'
    })
  })

  it.each([
    ['text', 'opus'],
    ['null', null],
    ['a list', ['opus']]
  ])('read an entry that is %s as Default', (_, entry) => {
    expect(agentChoice({ general: entry }, 'general')).toEqual(DEFAULT)
  })

  it('do not read a type from the prototype', () => {
    expect(agentChoice({}, 'toString')).toEqual(DEFAULT)
    expect(agentChoice({}, '__proto__')).toEqual(DEFAULT)
  })
})
