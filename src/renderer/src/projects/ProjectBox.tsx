import type { JSX } from 'react'
import type { ProjectsState } from '../../../shared/projects'

interface ProjectBoxProps {
  state: ProjectsState | null
}

/**
 * On top of the issue list (#111): the selected project's base folder, Rescan,
 * its repos and the folders that cannot be used.
 */
export function ProjectBox({ state }: ProjectBoxProps): JSX.Element | null {
  const project = state?.projects.find((candidate) => candidate.id === state.selectedProjectId)

  if (!state) return null
  if (!project) {
    return (
      <div className="project-box">
        <p className="placeholder">Add a project folder with + to get started.</p>
      </div>
    )
  }

  return (
    <section className="project-box" aria-label="Repos">
      <div className="project-box-head">
        {/* Cut at the start when narrow, so the project's own folder stays in sight. */}
        <span className="project-folder" title={project.baseFolder}>
          <span dir="ltr">{project.baseFolder}</span>
        </span>
        <button
          type="button"
          className="rescan"
          onClick={() => void window.hecaton.request('projects.rescan', { id: project.id })}
        >
          Rescan
        </button>
      </div>
      <ul className="repo-list">
        {project.repos.map((repo) => (
          <li key={repo.path} className="repo" title={repo.path}>
            {repo.owner}/{repo.name} <span className="repo-branch">{repo.defaultBranch}</span>
          </li>
        ))}
        {project.unusable.map((repo) => (
          <li key={repo.path} className="repo repo-unusable" title={repo.path}>
            {repo.folder}: {repo.reason}
          </li>
        ))}
        {project.repos.length === 0 && project.unusable.length === 0 ? (
          <li className="placeholder">No git repositories found in this folder.</li>
        ) : null}
      </ul>
    </section>
  )
}
