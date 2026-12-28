import { describe, expect, it } from 'vitest'
import { isFullPath, pathDelimiter, pathStyle, posixPath } from './full-paths'

describe('pathStyle (#460)', () => {
  it('is windows on Windows, and posix on macOS and Linux', () => {
    expect(pathStyle('win32')).toBe('windows')
    expect(pathStyle('darwin')).toBe('posix')
    expect(pathStyle('linux')).toBe('posix')
  })
})

describe('isFullPath (#460)', () => {
  it.each(['/Users/me/token', '/'])('takes %j as full on macOS and Linux', (path) => {
    expect(isFullPath(path, 'darwin')).toBe(true)
    expect(isFullPath(path, 'linux')).toBe(true)
  })

  it.each(['token', '.git', 'C:\\Users\\you\\token', 'C:/Users/you/token', ''])(
    'takes %j as not full on macOS and Linux',
    (path) => {
      expect(isFullPath(path, 'darwin')).toBe(false)
      expect(isFullPath(path, 'linux')).toBe(false)
    }
  )

  it.each(['C:\\Users\\you\\token', 'C:/Users/you/token', 'd:\\data'])(
    'takes %j, which starts with a drive, as full on Windows',
    (path) => {
      expect(isFullPath(path, 'win32')).toBe(true)
    }
  )

  it.each(['token', '.git', 'C:token', ''])('takes %j as not full on Windows', (path) => {
    expect(isFullPath(path, 'win32')).toBe(false)
  })
})

describe('posixPath (#460)', () => {
  it('leaves a full path on macOS and Linux as it is', () => {
    expect(posixPath('/Users/me/Library/Application Support/x', 'darwin')).toBe(
      '/Users/me/Library/Application Support/x'
    )
    expect(posixPath('/home/me/x', 'linux')).toBe('/home/me/x')
  })

  it('writes a Windows path in POSIX form, with the drive in lower case', () => {
    expect(posixPath('C:\\Users\\you\\x', 'win32')).toBe('/c/Users/you/x')
    expect(posixPath('C:/Users/you/x', 'win32')).toBe('/c/Users/you/x')
    expect(posixPath('d:\\My Data\\x', 'win32')).toBe('/d/My Data/x')
  })

  it('is null for a path that is not full', () => {
    expect(posixPath('teams/x', 'darwin')).toBeNull()
    expect(posixPath('C:\\Users\\you\\x', 'darwin')).toBeNull()
    expect(posixPath('teams\\x', 'win32')).toBeNull()
    expect(posixPath('C:x', 'win32')).toBeNull()
  })

  it('is null on Windows for a full path with no drive letter, which it cannot write', () => {
    expect(posixPath('\\\\server\\share\\x', 'win32')).toBeNull()
    expect(posixPath('\\Users\\you\\x', 'win32')).toBeNull()
  })
})

describe('pathDelimiter (#565)', () => {
  it('is ; on Windows and : on macOS and Linux', () => {
    expect(pathDelimiter('win32')).toBe(';')
    expect(pathDelimiter('darwin')).toBe(':')
    expect(pathDelimiter('linux')).toBe(':')
  })
})
