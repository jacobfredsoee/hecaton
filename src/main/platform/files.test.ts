import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appendPrivateFile, writePrivateFile } from './files'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'hecaton-files-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const mode = (path: string) => statSync(path).mode & 0o777

describe('writePrivateFile', () => {
  it('creates the file with mode 0600 and missing folders with 0700', async () => {
    const path = join(root, 'pairs', 'nested', 'memini.json')
    await writePrivateFile(path, '{"a":1}')
    expect(readFileSync(path, 'utf8')).toBe('{"a":1}')
    expect(mode(path)).toBe(0o600)
    expect(mode(join(root, 'pairs'))).toBe(0o700)
    expect(mode(join(root, 'pairs', 'nested'))).toBe(0o700)
  })

  it('replaces the content and leaves no temporary files', async () => {
    const path = join(root, 'projects.json')
    await writePrivateFile(path, 'old')
    await writePrivateFile(path, 'new')
    expect(readFileSync(path, 'utf8')).toBe('new')
    expect(mode(path)).toBe(0o600)
    expect(readdirSync(root)).toEqual(['projects.json'])
  })
})

describe('appendPrivateFile', () => {
  it('creates the file with mode 0600 and appends to it', async () => {
    const path = join(root, 'events', 'memini', 'pair-1.jsonl')
    await appendPrivateFile(path, '{"n":1}\n')
    await appendPrivateFile(path, '{"n":2}\n')
    expect(readFileSync(path, 'utf8')).toBe('{"n":1}\n{"n":2}\n')
    expect(mode(path)).toBe(0o600)
  })
})
