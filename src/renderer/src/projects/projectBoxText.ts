// What the project box on top of the issue list says about itself while it is
// collapsed to the folder and Rescan (#126). Pure, so it is tested without the
// window.

import type { ProjectView } from '../../../shared/projects'

/** The name of the arrow that opens or closes the box. */
export function projectBoxToggleName(open: boolean): string {
  return open ? 'Hide repos' : 'Show repos'
}

/** The arrow's tooltip: its name, and while collapsed how many repos it would show. */
export function projectBoxToggleTitle(open: boolean, repoCount: number): string {
  if (open) return projectBoxToggleName(open)
  return `Show ${repoCount} ${repoCount === 1 ? 'repo' : 'repos'}`
}

/**
 * A short note for the collapsed line, so a problem is not hidden there: the
 * folders that cannot be used, or that no repositories were found. Null when
 * there is nothing wrong.
 */
export function projectBoxNote(project: Pick<ProjectView, 'repos' | 'unusable'>): string | null {
  const unusable = project.unusable.length
  if (unusable === 1) return '1 folder cannot be used'
  if (unusable > 1) return `${unusable} folders cannot be used`
  if (project.repos.length === 0) return 'No git repositories found'
  return null
}
