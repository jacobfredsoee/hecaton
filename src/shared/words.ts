// Helpers for how the app words things, used by both the main process and the
// window (#498).

/** A count and its noun, singular for one and plural otherwise: `1 team`, `2 teams`. */
export function counted(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}
