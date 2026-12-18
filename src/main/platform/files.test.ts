import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { tempFolder } from '../../../test/helpers/git'
import {
  appendPrivateFile,
  fileExists,
  jsonFileWriter,
  readJsonOrSetAside,
  writePrivateFile
} from './files'

let folder: ReturnType<typeof tempFolder>
let root: string
beforeEach(() => {
  folder = tempFolder('hecaton-files-')
  root = folder.path
})
afterEach(() => folder.cleanup())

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

describe('fileExists', () => {
  it('is true for a file and for a folder', async () => {
    const path = join(root, 'there.txt')
    writeFileSync(path, 'x')
    expect(await fileExists(path)).toBe(true)
    expect(await fileExists(root)).toBe(true)
  })

  it('is false for a path that is not there, also under a folder that is not there', async () => {
    expect(await fileExists(join(root, 'missing.txt'))).toBe(false)
    expect(await fileExists(join(root, 'no-folder', 'missing.txt'))).toBe(false)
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

describe('jsonFileWriter', () => {
  it('writes the value as pretty JSON with a closing line break, mode 0600', async () => {
    const path = join(root, 'layout.json')
    await jsonFileWriter(path)({ version: 1, on: true })
    expect(readFileSync(path, 'utf8')).toBe('{\n  "version": 1,\n  "on": true\n}\n')
    expect(mode(path)).toBe(0o600)
  })

  it('leaves the second of two writes in a row', async () => {
    const path = join(root, 'keep-awake.json')
    const write = jsonFileWriter(path)
    await Promise.all([write({ on: true }), write({ on: false })])
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ on: false })
    expect(readdirSync(root)).toEqual(['keep-awake.json'])
  })

  it('writes the value as it was when the write was asked for', async () => {
    const path = join(root, 'pairs.json')
    const value = { next: 1 }
    const write = jsonFileWriter(path)(value)
    value.next = 2
    await write
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ next: 1 })
  })

  it('goes on with the next write after one fails', async () => {
    // A file where the folder should be: the folder cannot be made.
    const blocker = join(root, 'slots')
    writeFileSync(blocker, '')
    const write = jsonFileWriter(join(blocker, 'memini.json'))
    const failed = write({ n: 1 })
    // Asked before the first fails. The folder is freed as soon as it has
    // failed, before the second's turn.
    const freed = failed.catch(() => rmSync(blocker))
    const second = write({ n: 2 })
    await expect(failed).rejects.toThrow()
    await freed
    await second
    expect(JSON.parse(readFileSync(join(blocker, 'memini.json'), 'utf8'))).toEqual({ n: 2 })
  })
})

describe('readJsonOrSetAside', () => {
  const schema = z.object({ version: z.literal(1), on: z.boolean() })

  it('reads a file that fits the schema', async () => {
    const path = join(root, 'keep-awake.json')
    writeFileSync(path, JSON.stringify({ version: 1, on: true }))
    const report = vi.fn()
    expect(await readJsonOrSetAside(path, schema, report)).toEqual({ version: 1, on: true })
    expect(report).not.toHaveBeenCalled()
  })

  it('reads a missing file as null and reports nothing', async () => {
    const report = vi.fn()
    expect(await readJsonOrSetAside(join(root, 'keep-awake.json'), schema, report)).toBeNull()
    expect(report).not.toHaveBeenCalled()
    expect(readdirSync(root)).toEqual([])
  })

  it.each([
    ['not JSON', '{ broken'],
    ['the wrong shape', JSON.stringify({ version: 2, on: true })]
  ])('sets aside a file that is %s, reports it and reads null', async (_label, text) => {
    const path = join(root, 'keep-awake.json')
    writeFileSync(path, text)
    const report = vi.fn()
    expect(await readJsonOrSetAside(path, schema, report)).toBeNull()
    expect(readdirSync(root)).toEqual([expect.stringMatching(/^keep-awake\.json\.broken-\d+$/)])
    const [name = ''] = readdirSync(root)
    const aside = join(root, name)
    expect(readFileSync(aside, 'utf8')).toBe(text)
    expect(report).toHaveBeenCalledWith(
      `keep-awake.json could not be read. It was moved to ${aside}.`
    )
  })
})
