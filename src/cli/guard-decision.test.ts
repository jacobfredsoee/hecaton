import { posix, win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  editOf,
  guardDecision,
  resolvedPath,
  type GuardFolders,
  type RealPath
} from './guard-decision'

const CHECKOUT = '/code/app/.claude/worktrees/hecaton-1'

/**
 * A small file system: the folders and files that exist, and links, each
 * from its own path to the real path it points to. Every part of a path is
 * looked up from a real folder, as `resolvedPath` asks for them.
 */
const LINKS: Readonly<Record<string, string>> = {
  // macOS: /tmp and /var are links into /private.
  '/tmp': '/private/tmp',
  '/var': '/private/var',
  // A link inside the checkout to a folder outside it.
  [`${CHECKOUT}/shared`]: '/code/app/shared',
  // A checkout reached through a link.
  '/links': '/code/app/.claude/worktrees'
}
const EXISTS = new Set([
  '/code',
  '/code/app',
  '/code/app/src',
  '/code/app/shared',
  '/code/app/.claude',
  '/code/app/.claude/worktrees',
  CHECKOUT,
  `${CHECKOUT}/src`,
  '/code/app/.claude/worktrees/hecaton-2',
  '/private',
  '/private/tmp',
  '/private/var',
  '/private/var/folders',
  '/private/var/folders/xy',
  '/private/var/folders/xy/T',
  '/Users',
  '/Users/me',
  '/Users/me/.claude'
])
const realPath: RealPath = (path) => LINKS[path] ?? (EXISTS.has(path) ? path : null)

const FOLDERS: GuardFolders = {
  checkout: CHECKOUT,
  temp: ['/var/folders/xy/T/', '/tmp'],
  claude: '/Users/me/.claude'
}

const decide = (path: string, folders: GuardFolders = FOLDERS, cwd = '/code/app') =>
  guardDecision({ path, cwd }, folders, realPath, posix)

const refused = (path: string, checkout = CHECKOUT) => ({
  allowed: false,
  path,
  reason: `Hecaton keeps this team's agents in their checkout. ${path} is outside ${checkout}. Edit only inside ${checkout}, or ask a question if the change belongs elsewhere.`
})

/**
 * The same on Windows (#563): the guard is given `win32`, the path functions
 * Node has there. Windows finds a path written in any case and gives back
 * its real one, so the folders and links are looked up in lower case.
 */
const WINDOWS_CHECKOUT = 'C:\\code\\app\\.claude\\worktrees\\hecaton-1'
const WINDOWS_LINKS: Readonly<Record<string, string>> = {
  // A junction inside the checkout to a folder outside it.
  [`${WINDOWS_CHECKOUT}\\shared`]: 'C:\\code\\app\\shared'
}
const WINDOWS_EXISTS = [
  'C:\\code',
  'C:\\code\\app',
  'C:\\code\\app\\src',
  'C:\\code\\app\\shared',
  'C:\\code\\app\\.claude',
  'C:\\code\\app\\.claude\\worktrees',
  WINDOWS_CHECKOUT,
  `${WINDOWS_CHECKOUT}\\src`,
  'C:\\code\\app\\.claude\\worktrees\\hecaton-2',
  'C:\\Users',
  'C:\\Users\\you',
  'C:\\Users\\you\\.claude',
  'C:\\Users\\you\\AppData',
  'C:\\Users\\you\\AppData\\Local',
  'C:\\Users\\you\\AppData\\Local\\Temp'
]
const windowsReal = new Map([
  ...WINDOWS_EXISTS.map((path) => [path.toLowerCase(), path] as const),
  ...Object.entries(WINDOWS_LINKS).map(([from, to]) => [from.toLowerCase(), to] as const)
])
const windowsRealPath: RealPath = (path) => windowsReal.get(path.toLowerCase()) ?? null

const WINDOWS_FOLDERS: GuardFolders = {
  checkout: WINDOWS_CHECKOUT,
  temp: ['C:\\Users\\you\\AppData\\Local\\Temp', '/tmp'],
  claude: 'C:\\Users\\you\\.claude'
}

const decideOnWindows = (path: string, cwd = 'C:\\code\\app') =>
  guardDecision({ path, cwd }, WINDOWS_FOLDERS, windowsRealPath, win32)
const refusedOnWindows = (path: string) => refused(path, WINDOWS_CHECKOUT)

describe('guardDecision (#300)', () => {
  it('allows an edit inside the checkout, a new file and a new folder too', () => {
    expect(decide(`${CHECKOUT}/src/main.ts`)).toEqual({ allowed: true })
    expect(decide(`${CHECKOUT}/new/folder/file.ts`)).toEqual({ allowed: true })
    expect(decide(`${CHECKOUT}/src/../README.md`)).toEqual({ allowed: true })
  })

  it('refuses an edit outside the checkout, such as your own working copy, and says why', () => {
    expect(decide('/code/app/src/main.ts')).toEqual(refused('/code/app/src/main.ts'))
    // A folder whose name starts with the checkout's is not in it.
    expect(decide('/code/app/.claude/worktrees/hecaton-10/a.ts')).toEqual(
      refused('/code/app/.claude/worktrees/hecaton-10/a.ts')
    )
  })

  it('refuses a path that leaves the checkout with .., and names it resolved', () => {
    expect(decide(`${CHECKOUT}/../hecaton-2/a.ts`)).toEqual(
      refused('/code/app/.claude/worktrees/hecaton-2/a.ts')
    )
    expect(decide(`${CHECKOUT}/src/../../../../src/main.ts`)).toEqual(
      refused('/code/app/src/main.ts')
    )
  })

  it('refuses a path that leaves the checkout through a link, also with .. after the link', () => {
    expect(decide(`${CHECKOUT}/shared/a.ts`)).toEqual(refused('/code/app/shared/a.ts'))
    // Read as written, this would be inside the checkout; the system goes up from the link's target.
    expect(decide(`${CHECKOUT}/shared/../notes.md`)).toEqual(refused('/code/app/notes.md'))
  })

  it('reads a relative path from the session folder', () => {
    expect(decide('src/main.ts', FOLDERS, CHECKOUT)).toEqual({ allowed: true })
    expect(decide('../hecaton-2/a.ts', FOLDERS, CHECKOUT)).toEqual(
      refused('/code/app/.claude/worktrees/hecaton-2/a.ts')
    )
  })

  it('allows the temp folders, each compared with its links resolved', () => {
    expect(decide('/tmp/scratch.txt')).toEqual({ allowed: true })
    expect(decide('/private/tmp/scratch.txt')).toEqual({ allowed: true })
    expect(decide('/var/folders/xy/T/hecaton/notes.md')).toEqual({ allowed: true })
    expect(decide('/var/folders/xy/other.md')).toEqual(refused('/private/var/folders/xy/other.md'))
  })

  it("allows Claude Code's own folder, where its memory is", () => {
    expect(decide('/Users/me/.claude/projects/app/memory/MEMORY.md')).toEqual({ allowed: true })
    expect(decide('/Users/me/.claude-other/a.md')).toEqual(refused('/Users/me/.claude-other/a.md'))
  })

  it('compares with a checkout given through a link', () => {
    const folders = { ...FOLDERS, checkout: '/links/hecaton-1' }
    expect(decide(`${CHECKOUT}/src/main.ts`, folders)).toEqual({ allowed: true })
    expect(decide('/links/hecaton-1/src/main.ts', folders)).toEqual({ allowed: true })
  })

  it('refuses every edit but in the temp folders and ~/.claude for a team with no checkout', () => {
    const none = { ...FOLDERS, checkout: null }
    expect(decide(`${CHECKOUT}/src/main.ts`, none)).toEqual({
      allowed: false,
      path: `${CHECKOUT}/src/main.ts`,
      reason: "Hecaton keeps this team's agents from editing files: this team has no checkout."
    })
    expect(decide('/tmp/plan.md', none)).toEqual({ allowed: true })
    expect(decide('/Users/me/.claude/plans/plan.md', none)).toEqual({ allowed: true })
  })
})

describe('guardDecision on Windows (#563)', () => {
  it('allows an edit inside the checkout, written with \\ or / and in any case', () => {
    expect(decideOnWindows(`${WINDOWS_CHECKOUT}\\src\\main.ts`)).toEqual({ allowed: true })
    expect(decideOnWindows('C:/code/app/.claude/worktrees/hecaton-1/src/main.ts')).toEqual({
      allowed: true
    })
    expect(decideOnWindows('c:\\CODE\\app\\.claude\\worktrees\\hecaton-1\\a.ts')).toEqual({
      allowed: true
    })
    expect(decideOnWindows(`${WINDOWS_CHECKOUT}\\new\\folder\\file.ts`)).toEqual({
      allowed: true
    })
    expect(decideOnWindows(`${WINDOWS_CHECKOUT}\\src\\..\\README.md`)).toEqual({ allowed: true })
  })

  it('refuses an edit outside the checkout, on its drive or another, and names it resolved', () => {
    expect(decideOnWindows('C:\\code\\app\\src\\main.ts')).toEqual(
      refusedOnWindows('C:\\code\\app\\src\\main.ts')
    )
    expect(decideOnWindows('C:/code/app/src/main.ts')).toEqual(
      refusedOnWindows('C:\\code\\app\\src\\main.ts')
    )
    expect(decideOnWindows('C:\\code\\app\\.claude\\worktrees\\hecaton-10\\a.ts')).toEqual(
      refusedOnWindows('C:\\code\\app\\.claude\\worktrees\\hecaton-10\\a.ts')
    )
    expect(decideOnWindows('D:\\code\\app\\.claude\\worktrees\\hecaton-1\\a.ts')).toEqual(
      refusedOnWindows('D:\\code\\app\\.claude\\worktrees\\hecaton-1\\a.ts')
    )
  })

  it('refuses a path that leaves the checkout with .. or through a junction', () => {
    expect(decideOnWindows(`${WINDOWS_CHECKOUT}\\..\\hecaton-2\\a.ts`)).toEqual(
      refusedOnWindows('C:\\code\\app\\.claude\\worktrees\\hecaton-2\\a.ts')
    )
    expect(decideOnWindows(`${WINDOWS_CHECKOUT}\\shared\\..\\notes.md`)).toEqual(
      refusedOnWindows('C:\\code\\app\\notes.md')
    )
  })

  it('reads a relative path from the session folder', () => {
    expect(decideOnWindows('src\\main.ts', WINDOWS_CHECKOUT)).toEqual({ allowed: true })
    expect(decideOnWindows('..\\hecaton-2\\a.ts', WINDOWS_CHECKOUT)).toEqual(
      refusedOnWindows('C:\\code\\app\\.claude\\worktrees\\hecaton-2\\a.ts')
    )
  })

  it("allows the temp folder and Claude Code's own folder", () => {
    expect(decideOnWindows('C:\\Users\\you\\AppData\\Local\\Temp\\hecaton\\notes.md')).toEqual({
      allowed: true
    })
    expect(decideOnWindows('C:\\Users\\you\\.claude\\projects\\app\\memory\\MEMORY.md')).toEqual({
      allowed: true
    })
    expect(decideOnWindows('C:\\Users\\you\\.claude-other\\a.md')).toEqual(
      refusedOnWindows('C:\\Users\\you\\.claude-other\\a.md')
    )
  })
})

describe('resolvedPath (#300)', () => {
  it('resolves links and .. part by part from the root, and the rest as written once a part does not exist', () => {
    expect(resolvedPath('/tmp/a/../b', '/', realPath, posix)).toBe('/private/tmp/b')
    expect(resolvedPath('/nowhere/x/../y', '/', realPath, posix)).toBe('/nowhere/y')
    expect(resolvedPath('/', '/', realPath, posix)).toBe('/')
    expect(resolvedPath('./src//main.ts', CHECKOUT, realPath, posix)).toBe(
      `${CHECKOUT}/src/main.ts`
    )
  })

  it('reads a Windows path from its drive, with either separator (#563)', () => {
    const resolved = (path: string) => resolvedPath(path, 'C:\\code', windowsRealPath, win32)
    expect(resolved('c:/code/app/src/../README.md')).toBe('C:\\code\\app\\README.md')
    expect(resolved('C:\\nowhere\\x\\..\\y')).toBe('C:\\nowhere\\y')
    expect(resolved('app\\src')).toBe('C:\\code\\app\\src')
    expect(resolved('C:\\')).toBe('C:\\')
  })

  it('keeps a \\ in a name on macOS and Linux, where it is no separator (#563)', () => {
    expect(resolvedPath('/nowhere/a\\b', '/', realPath, posix)).toBe('/nowhere/a\\b')
  })
})

describe('editOf (#300)', () => {
  it("reads the file of Edit and Write, and a notebook's, with the session folder", () => {
    expect(
      editOf({
        cwd: '/code',
        tool_name: 'Write',
        tool_input: { file_path: '/code/a', content: 'x' }
      })
    ).toEqual({ path: '/code/a', cwd: '/code' })
    expect(
      editOf({ cwd: '/code', tool_name: 'NotebookEdit', tool_input: { notebook_path: 'n.ipynb' } })
    ).toEqual({ path: 'n.ipynb', cwd: '/code' })
  })

  it('says what is missing, so the guard refuses rather than guesses', () => {
    expect(editOf({ cwd: '/code', tool_input: {} })).toEqual({
      error: 'The tool call names no file_path or notebook_path.'
    })
    expect(editOf(null)).toEqual({ error: 'The tool call names no file_path or notebook_path.' })
    expect(editOf({ tool_input: { file_path: '/code/a' } })).toEqual({
      error: 'The tool call has no absolute cwd.'
    })
  })
})
