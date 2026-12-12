// The effort an agent runs at (#103): Claude Code's `--effort` levels. Unlike
// models, the levels are a fixed list in `claude --help`, so the app offers
// exactly these and accepts nothing else.

/** The levels of `claude --effort`, lowest first (Claude Code 2.1.332). */
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

export type Effort = (typeof EFFORT_LEVELS)[number]

export function isEffort(value: unknown): value is Effort {
  return typeof value === 'string' && (EFFORT_LEVELS as readonly string[]).includes(value)
}

/** What is wrong with an effort level, said next to its field; null when it is one of the levels. */
export function effortProblem(value: string): string | null {
  return isEffort(value)
    ? null
    : `"${value}" is not an effort level. Use ${EFFORT_LEVELS.slice(0, -1).join(', ')} or max.`
}
