import type { JSX } from 'react'
import type { ProjectsState } from '../../../shared/projects'

interface ProjectBarProps {
  state: ProjectsState | null
}

/** Under the tabs: the selected project's repos, the ones that cannot be used, and Rescan. */
export function ProjectBar({ state }: ProjectBarProps): JSX.Element {
  const project = state?.projects.find((candidate) => candidate.id === state.selectedProjectId)

  if (!state) return <div className="project-bar" />
  if (!project) {
    return (
      <div className="project-bar">
        <span className="placeholder">Add a project folder with + to get started.</span>
      </div>
    )
  }

  return (
    <section className="project-bar" aria-label="Repos">
      <span className="project-folder" title={project.baseFolder}>
        {project.baseFolder}
      </span>
      <button
        type="button"
        className="rescan"
        onClick={() => void window.hecaton.request('projects.rescan', { id: project.id })}
      >
        Rescan
      </button>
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
