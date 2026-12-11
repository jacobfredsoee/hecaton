import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: resolve(__dirname, '..') })

async function restrictedImportErrors(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return (result?.messages ?? [])
    .filter((message) => message.ruleId === 'no-restricted-imports')
    .map((message) => message.message)
}

describe('the "only platform spawns processes" lint rule', () => {
  it.each([
    "import { spawn } from 'node:child_process'",
    "import { execFile } from 'child_process'",
    "import { spawn } from 'node-pty'",
    "export { spawn } from 'node:child_process'"
  ])('fails on %s outside src/main/platform/', async (code) => {
    expect(await restrictedImportErrors(`${code}\n`, 'src/main/forge/gh.ts')).toEqual([
      expect.stringContaining('Only src/main/platform/ may spawn processes.')
    ])
  })

  it('fails in the window and the preload too', async () => {
    const code = "import { spawn } from 'node:child_process'\n"
    expect(await restrictedImportErrors(code, 'src/renderer/src/App.tsx')).toHaveLength(1)
    expect(await restrictedImportErrors(code, 'src/preload/index.ts')).toHaveLength(1)
  })

  it('allows it inside src/main/platform/', async () => {
    const code = "import { spawn } from 'node:child_process'\n"
    expect(await restrictedImportErrors(code, 'src/main/platform/exec.ts')).toEqual([])
  })
})
