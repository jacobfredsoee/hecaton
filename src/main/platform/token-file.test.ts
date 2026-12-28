import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { checkTokenFile } from './token-file'

describe('checkTokenFile', () => {
  let dir: { path: string; cleanup(): void }
  beforeEach(() => {
    dir = tempFolder('hecaton-token-')
  })
  afterEach(() => dir.cleanup())

  // Reads the real POSIX permission bits chmod sets, which Windows does not have.
  it.skipIf(process.platform === 'win32')(
    'tells a private file from one others can read, a folder and nothing',
    () => {
      const own = join(dir.path, 'own')
      const shared = join(dir.path, 'shared')
      writeFileSync(own, 'secret')
      writeFileSync(shared, 'secret')
      chmodSync(own, 0o600)
      chmodSync(shared, 0o644)
      mkdirSync(join(dir.path, 'folder'))
      expect(checkTokenFile(own, 'darwin')).toEqual({
        exists: true,
        isFile: true,
        sharedRead: false
      })
      expect(checkTokenFile(shared, 'darwin')).toEqual({
        exists: true,
        isFile: true,
        sharedRead: true
      })
      expect(checkTokenFile(join(dir.path, 'folder'), 'darwin')).toMatchObject({ isFile: false })
      expect(checkTokenFile(join(dir.path, 'missing'), 'darwin')).toEqual({ exists: false })
    }
  )

  // #460: on Windows every file's mode is 0o666, so it says nothing about who can read it.
  it('never says others can read a file on Windows, where its mode does not tell', () => {
    const shared = join(dir.path, 'shared')
    writeFileSync(shared, 'secret')
    chmodSync(shared, 0o666)
    expect(checkTokenFile(shared, 'win32')).toEqual({
      exists: true,
      isFile: true,
      sharedRead: false
    })
    expect(checkTokenFile(join(dir.path, 'missing'), 'win32')).toEqual({ exists: false })
  })
})
