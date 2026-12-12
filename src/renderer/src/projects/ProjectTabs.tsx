import { useState, type JSX } from 'react'
import { UsageBar } from '../usage/UsageBar'
import type { ProjectsState, ProjectView } from '../../../shared/projects'

interface ProjectTabsProps {
  state: ProjectsState | null
  onOpenSettings(): void
  /** How many things need you, by project id. */
  needs: ReadonlyMap<string, number>
}

/** The project tabs across the top, with `+` to add one. */
export function ProjectTabs({ state, onOpenSettings, needs }: ProjectTabsProps): JSX.Element {
  const [removing, setRemoving] = useState<ProjectView | null>(null)
  const [error, setError] = useState<string | null>(null)

  const add = async (): Promise<void> => {
    const result = await window.hecaton.request('projects.add')
    setError(result.ok ? null : result.error.message)
  }

  const remove = async (project: ProjectView): Promise<void> => {
    setRemoving(null)
    const result = await window.hecaton.request('projects.remove', { id: project.id })
    setError(result.ok ? null : result.error.message)
  }

  return (
    <nav className="tab-bar" aria-label="Projects">
      <div className="project-tabs" role="tablist" aria-label="Projects">
        {state?.projects.map((project) => {
          const selected = project.id === state.selectedProjectId
          return (
            <div key={project.id} className="project-tab" data-selected={selected}>
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                title={project.baseFolder}
                onClick={() => void window.hecaton.request('projects.select', { id: project.id })}
              >
                {project.name}
                {needs.get(project.id) ? (
                  <span className="needs-count" aria-label={`${needs.get(project.id)} need you`}>
                    {needs.get(project.id)}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="project-tab-remove"
                aria-label={`Remove ${project.name}`}
                onClick={() => setRemoving(project)}
              >
                ×
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="project-add"
        aria-label="Add project"
        title="Add project"
        onClick={() => void add()}
      >
        +
      </button>
      <UsageBar />
      {state?.selectedProjectId ? (
        <button type="button" className="tab-bar-settings" onClick={onOpenSettings}>
          Settings
        </button>
      ) : null}
      {error ? (
        <span className="tab-bar-error" role="alert">
          {error}
        </span>
      ) : null}
      {removing ? (
        <div className="confirm" role="dialog" aria-label="Remove project">
          <p>
            Remove {removing.name} from Hecaton? This only forgets the project. Nothing in{' '}
            {removing.baseFolder} is changed.
          </p>
          <button type="button" onClick={() => void remove(removing)}>
            Remove
          </button>
          <button type="button" onClick={() => setRemoving(null)}>
            Cancel
          </button>
        </div>
      ) : null}
    </nav>
  )
}
