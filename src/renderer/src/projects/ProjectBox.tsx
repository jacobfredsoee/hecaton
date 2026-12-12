import type { JSX } from 'react'
import type { ProjectsState } from '../../../shared/projects'
import { useProjectBoxOpen } from '../layout/useProjectBoxOpen'
import { projectBoxNote, projectBoxToggleName, projectBoxToggleTitle } from './projectBoxText'

interface ProjectBoxProps {
  state: ProjectsState | null
}

/**
 * On top of the issue list (#111): the selected project's base folder, Rescan,
 * its repos and the folders that cannot be used. It starts collapsed to one
 * line with the folder and Rescan, and a note when something is wrong (#126).
 */
export function ProjectBox({ state }: ProjectBoxProps): JSX.Element | null {
  const [open, setOpen] = useProjectBoxOpen()
  const project = state?.projects.find((candidate) => candidate.id === state.selectedProjectId)

  if (!state) return null
  if (!project) {
    return (
      <div className="project-box">
        <p className="placeholder">Add a project folder with + to get started.</p>
      </div>
    )
  }

  const toggle = (): void => setOpen(!open)
  const note = open ? null : projectBoxNote(project)

  return (
    <section className="project-box" aria-label="Repos">
      <div className="project-box-head">
        <button
          type="button"
          className="project-box-toggle"
          aria-expanded={open}
          aria-label={projectBoxToggleName(open)}
          title={projectBoxToggleTitle(open, project.repos.length)}
          onClick={toggle}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M4.5 2.5 8 6l-3.5 3.5" />
          </svg>
        </button>
        {/*
         * A click on the folder opens or closes the box too; the arrow is how
         * the keyboard does it. Cut at the start when narrow, so the project's
         * own folder stays in sight.
         */}
        <span className="project-folder" title={project.baseFolder} onClick={toggle}>
          <span dir="ltr">{project.baseFolder}</span>
        </span>
        {note ? <span className="project-box-note">{note}</span> : null}
        <button
          type="button"
          className="rescan"
          onClick={() => void window.hecaton.request('projects.rescan', { id: project.id })}
        >
          Rescan
        </button>
      </div>
      {open ? (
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
      ) : null}
    </section>
  )
}
