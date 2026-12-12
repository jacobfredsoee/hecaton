import { describe, expect, it } from 'vitest'
import { parseChatNameArgs } from './chat-name-args'

const FILE =
  '/Users/me/Library/Application Support/Hecaton/chat-names/0123456789abcdef0123456789abcdef.json'

function ok(argv: string[]) {
  const result = parseChatNameArgs(argv)
  if ('error' in result) throw new Error(result.error)
  return result
}

function error(argv: string[]): string {
  const result = parseChatNameArgs(argv)
  if (!('error' in result)) throw new Error('expected an error')
  return result.error
}

describe('parseChatNameArgs (#144)', () => {
  it('takes the file and the name, in either order', () => {
    expect(ok(['--file', FILE, 'Queue release test'])).toEqual({
      file: FILE,
      name: 'Queue release test'
    })
    expect(ok(['Queue release test', `--file=${FILE}`])).toEqual({
      file: FILE,
      name: 'Queue release test'
    })
  })

  it('keeps the name as a name from Rename: one line, trimmed, at most 60 characters', () => {
    expect(ok(['--file', FILE, '  Name chats\nfrom context  ']).name).toBe(
      'Name chats from context'
    )
    expect(ok(['--file', FILE, 'x'.repeat(80)]).name).toBe('x'.repeat(60))
  })

  it('refuses an empty name, and says what to give', () => {
    expect(error(['--file', FILE, '   '])).toBe(
      'The name is empty. Give a few words that say what this chat is about.'
    )
    expect(error(['--file', FILE])).toBe('Give the name last, in quotes.')
  })

  it('refuses a name in several arguments: it was not quoted', () => {
    expect(error(['--file', FILE, 'Queue', 'release'])).toBe(
      'Give the name as one argument, in quotes, not "Queue" "release".'
    )
  })

  it('refuses a missing, relative or foreign file', () => {
    expect(error(['Queue release test'])).toBe(
      '--file is required. Copy it exactly from your brief.'
    )
    expect(error(['--file'])).toBe('--file needs a value.')
    expect(error(['--file', FILE, '--file', FILE, 'x'])).toBe('--file is given twice.')
    expect(error(['--file', 'chat-names/0123456789abcdef0123456789abcdef.json', 'x'])).toMatch(
      /^--file must be the file your brief names/
    )
    expect(error(['--file', '/Users/me/.zshrc', 'x'])).toMatch(
      /^--file must be the file your brief names/
    )
  })

  it('refuses an unknown flag', () => {
    expect(error(['--file', FILE, '--force', 'x'])).toBe('Unknown flag --force.')
  })
})
