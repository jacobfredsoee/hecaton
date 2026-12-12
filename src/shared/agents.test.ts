import { describe, expect, it } from 'vitest'
import { CHAT_NAME_MAX, chatName, firstCharacters } from './agents'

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
