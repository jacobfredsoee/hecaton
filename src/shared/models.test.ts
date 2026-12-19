import { describe, expect, it } from 'vitest'
import { isEffort } from './effort'
import { choiceText, modelLine, pendingLine } from './models'

const opus = { id: 'claude-opus-5-5', displayName: 'Opus 5.5' }
const sonnet = { id: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5' }

describe('modelLine', () => {
  it('shows the model and effort the status line reports', () => {
    expect(modelLine({ model: null, effort: null }, { model: opus, effort: 'high' })).toBe(
      'Opus 5.5, high effort'
    )
    expect(modelLine({ model: 'opus', effort: 'high' }, { model: opus, effort: 'high' })).toBe(
      'Opus 5.5, high effort'
    )
  })

  it('says what was asked for when the session runs something else', () => {
    expect(modelLine({ model: 'opus', effort: null }, { model: sonnet, effort: null })).toBe(
      'Sonnet 5.5 (asked for opus)'
    )
    expect(modelLine({ model: null, effort: 'high' }, { model: opus, effort: 'low' })).toBe(
      'Opus 5.5, low effort (asked for high)'
    )
  })

  it('shows what was asked for, not confirmed, until the status line reports', () => {
    expect(modelLine({ model: 'opus', effort: 'high' }, null)).toBe(
      'opus, high effort, not confirmed yet'
    )
    expect(modelLine({ model: null, effort: 'max' }, null)).toBe('max effort, not confirmed yet')
    expect(modelLine({ model: 'opus', effort: null }, null)).toBe('opus, not confirmed yet')
  })

  it('shows the effort asked for, or none, when the status line names no effort', () => {
    expect(modelLine({ model: null, effort: 'high' }, { model: opus, effort: null })).toBe(
      'Opus 5.5, high effort'
    )
    expect(modelLine({ model: null, effort: null }, { model: opus, effort: null })).toBe('Opus 5.5')
  })

  it('is null when nothing is known', () => {
    expect(modelLine({ model: null, effort: null }, null)).toBeNull()
    expect(modelLine({ model: null, effort: null }, { model: null, effort: null })).toBeNull()
  })
})

describe('pendingLine', () => {
  const asked = { model: 'opus', effort: 'high' } as const

  it('names only what changes', () => {
    expect(pendingLine(asked, { model: 'opus', effort: 'low' })).toBe(
      'Restarts on low effort when idle'
    )
    expect(pendingLine(asked, { model: 'sonnet', effort: 'high' })).toBe(
      'Restarts on sonnet when idle'
    )
    expect(pendingLine(asked, { model: 'sonnet', effort: 'max' })).toBe(
      'Restarts on sonnet, max effort when idle'
    )
  })

  it('says your default for a choice taken away', () => {
    expect(pendingLine(asked, { model: null, effort: 'high' })).toBe(
      'Restarts on your default model when idle'
    )
    expect(pendingLine(asked, { model: 'opus', effort: null })).toBe(
      'Restarts on your default effort when idle'
    )
  })

  it('names both when nothing changes', () => {
    expect(pendingLine(asked, asked)).toBe('Restarts on opus, high effort when idle')
  })
})

describe('effort levels', () => {
  it('accepts only the five levels of claude --effort', () => {
    for (const level of ['low', 'medium', 'high', 'xhigh', 'max']) {
      expect(isEffort(level)).toBe(true)
    }
    for (const level of ['', 'High', 'huge', 'auto', ' high']) expect(isEffort(level)).toBe(false)
  })
})

// #432: what the lead chose for an agent, as its request and the app's answer say it.
describe('choiceText', () => {
  it('names the model and the effort chosen, and leaves out a part not chosen', () => {
    expect(choiceText({ model: 'sonnet', effort: 'high' })).toBe('sonnet, high effort')
    expect(choiceText({ model: 'claude-haiku-5-5' })).toBe('claude-haiku-5-5')
    expect(choiceText({ effort: 'low' })).toBe('low effort')
    expect(choiceText({ model: null, effort: 'max' })).toBe('max effort')
  })
})
