// The programs a test runs in place of `claude` and `gh` (#463). The fakes in
// test/fakes/bin/ are Node scripts, and Windows starts only a `.exe` or `.com`
// without a shell (docs/wiki/finding-programs.md), so a fake on the PATH is
// never found there. A test on Windows names in HECATON_E2E_PROGRAMS what to
// start for each instead, such as Node with the fake's script. It is honoured
// only when the same environment has HECATON_E2E=1, which only tests set.

import { z } from 'zod'

/** The variable that names a test's programs: JSON, each name to a program and its first arguments. */
export const TEST_PROGRAMS_VARIABLE = 'HECATON_E2E_PROGRAMS'

const testProgramsSchema = z.record(z.string(), z.tuple([z.string()], z.string()))

/** A program to start, with its arguments. */
export interface ProgramCall {
  command: string
  args: readonly string[]
}

/**
 * What a test starts for `command` with `args` in `env`: the program and first
 * arguments HECATON_E2E_PROGRAMS names for `command`, then `args`. Undefined
 * when the test names none for it, or when `env` has no HECATON_E2E=1. Throws
 * when the variable is set but is not such a list, so a test that set it
 * wrong fails loudly.
 */
export function testProgram(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv
): ProgramCall | undefined {
  const text = env[TEST_PROGRAMS_VARIABLE]
  if (env['HECATON_E2E'] !== '1' || text === undefined) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = undefined
  }
  const programs = testProgramsSchema.safeParse(parsed)
  if (!programs.success) {
    throw new Error(`${TEST_PROGRAMS_VARIABLE} is not a JSON object of names to commands`)
  }
  const named = Object.hasOwn(programs.data, command) ? programs.data[command] : undefined
  if (named === undefined) return undefined
  const [program, ...first] = named
  return { command: program, args: [...first, ...args] }
}
