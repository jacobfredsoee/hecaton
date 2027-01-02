import { describe, expect, it } from 'vitest'
import {
  agentLine,
  capitalized,
  CHAT_NAME_MAX,
  chatName,
  firstCharacters,
  noteText,
  trustStartLabel,
  type AgentView
} from './agents'

describe('firstCharacters', () => {
  it('counts characters as you see them, and never cuts one in half', () => {
    const family = '👨‍👩‍👧' // three people joined into one emoji
    const flag = '🇩🇰'
    const accent = 'é' // e with a combining accent
    expect(firstCharacters(`ab${family}${flag}${accent}cd`, 5)).toBe(`ab${family}${flag}${accent}`)
    expect(firstCharacters(`${family}${family}`, 1)).toBe(family)
    expect(firstCharacters('short', 60)).toBe('short')
    expect(firstCharacters('', 3)).toBe('')
  })
})

describe('chatName (#115)', () => {
  it('keeps one trimmed line', () => {
    expect(chatName('  Mirror figure  ')).toBe('Mirror figure')
    expect(chatName('two\nlines\r\n\tand more')).toBe('two lines and more')
  })

  it('cuts at 60 characters, an emoji being one, and trims what is left', () => {
    expect(chatName('a'.repeat(61))).toBe('a'.repeat(CHAT_NAME_MAX))
    const flag = '🇩🇰'
    expect(chatName(`${'a'.repeat(59)}${flag}${flag}`)).toBe(`${'a'.repeat(59)}${flag}`)
    expect(chatName(`${'a'.repeat(59)} b`)).toBe('a'.repeat(59))
  })

  it('is null when nothing is left, for "Chat N"', () => {
    expect(chatName('')).toBeNull()
    expect(chatName(' \n\t ')).toBeNull()
  })
})

describe('capitalized (#325)', () => {
  it('capitalises the first letter and keeps the rest as it is', () => {
    expect(capitalized('worker')).toBe('Worker')
    expect(capitalized('code-reviewer')).toBe('Code-reviewer')
    expect(capitalized('in review, round 1')).toBe('In review, round 1')
    expect(capitalized('Taskmaster')).toBe('Taskmaster')
    expect(capitalized('qA')).toBe('QA')
  })

  it('leaves an empty text empty', () => {
    expect(capitalized('')).toBe('')
  })
})

describe('noteText (#396)', () => {
  it('says the role capitalised, a colon, then the text', () => {
    expect(noteText({ role: 'taskmaster', text: 'ask Jacob' })).toBe('Taskmaster: ask Jacob')
  })

  it('is the text alone when the note has no role', () => {
    expect(noteText({ role: null, text: 'ask Jacob' })).toBe('ask Jacob')
  })
})

describe('agentLine (#174, #532)', () => {
  const agent = (
    what: string,
    modelLine: string | null,
    pendingChange: AgentView['pendingChange'] = null
  ): Pick<AgentView, 'what' | 'modelLine' | 'asked' | 'pendingChange'> => ({
    what,
    modelLine,
    asked: { model: 'opus', effort: 'xhigh' },
    pendingChange
  })

  it("starts a chat's line with its type, then its model line", () => {
    expect(agentLine(agent('Generalist', 'Opus 5.5, xhigh effort'))).toBe(
      'Generalist · Opus 5.5, xhigh effort'
    )
    expect(agentLine(agent('Generalist', 'opus, xhigh effort, not confirmed yet'))).toBe(
      'Generalist · opus, xhigh effort, not confirmed yet'
    )
  })

  it("starts every other agent's line with the name the app gives it", () => {
    // An agent from the bar, of a team, a talk and an explainer.
    expect(agentLine(agent('Reviewer 2', 'Opus 5.5, xhigh effort'))).toBe(
      'Reviewer 2 · Opus 5.5, xhigh effort'
    )
    expect(agentLine(agent('Worker', 'Opus 5.5, xhigh effort'))).toBe(
      'Worker · Opus 5.5, xhigh effort'
    )
    expect(agentLine(agent('Talk #12', 'Opus 5.5, xhigh effort'))).toBe(
      'Talk #12 · Opus 5.5, xhigh effort'
    )
    expect(agentLine(agent('Explain #12', 'Opus 5.5, xhigh effort'))).toBe(
      'Explain #12 · Opus 5.5, xhigh effort'
    )
  })

  it('is what it is alone when nothing is known of the model', () => {
    expect(agentLine(agent('Generalist', null))).toBe('Generalist')
    expect(agentLine(agent('Worker', null))).toBe('Worker')
  })

  it('ends with a change waiting for the agent to be idle', () => {
    const sonnet = { model: 'sonnet', effort: 'xhigh' } as const
    expect(agentLine(agent('Generalist', 'Opus 5.5, xhigh effort', sonnet))).toBe(
      'Generalist · Opus 5.5, xhigh effort. Restarts on sonnet when idle'
    )
    expect(agentLine(agent('Reviewer 2', null, sonnet))).toBe(
      'Reviewer 2. Restarts on sonnet when idle'
    )
  })
})

describe('trustStartLabel', () => {
  it('names the button that starts what waits for the folder to be trusted', () => {
    expect(trustStartLabel({ talk: null, role: null })).toBe('Start chat')
    expect(trustStartLabel({ talk: 'o/app#12', role: null })).toBe('Start talk')
    // An agent of a role from the agent bar (#201), by the role's title.
    expect(trustStartLabel({ talk: null, role: { title: 'Reviewer' } })).toBe('Start Reviewer')
    // A team's explainer (#305).
    expect(trustStartLabel({ talk: null, role: null, explain: 'pair-1' })).toBe('Start explainer')
    // A team's start on an issue (#618).
    expect(trustStartLabel({ talk: null, role: null, team: 'o/app#3' })).toBe('Start team')
  })
})
