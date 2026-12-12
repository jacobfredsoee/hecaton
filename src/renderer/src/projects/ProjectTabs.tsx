import { useState, type JSX } from 'react'
import { UsageBar } from '../usage/UsageBar'
import type { ProjectActivity } from '../../../shared/activity'
import type { ProjectsState, ProjectView } from '../../../shared/projects'

interface ProjectTabsProps {
  state: ProjectsState | null
  onOpenSettings(): void
  /** How many things need you, by project id. */
  needs: ReadonlyMap<string, number>
  /** What runs in each project, by project id (#82). */
  activity: ReadonlyMap<string, ProjectActivity>
}

/**
 * A small ring on the tab of a project where something runs (#82). It turns
 * slowly while an agent works and stands still while all of them wait. It has
 * no number, so it is told apart from the count of what needs you by its
 * shape, not only its colour.
 */
function ActivityIcon({ activity }: { activity: ProjectActivity }): JSX.Element {
  return (
    <span
      className="activity-icon"
      role="img"
      aria-label={activity.label}
      title={activity.label}
      data-state={activity.state}
    >
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <circle className="activity-track" cx="6" cy="6" r="4.5" />
        <path className="activity-arc" d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" />
      </svg>
    </span>
  )
}

/** The project tabs across the top, with `+` to add one. */
export function ProjectTabs({
  state,
  onOpenSettings,
  needs,
  activity
}: ProjectTabsProps): JSX.Element {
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
          const running = activity.get(project.id)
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
                {running && running.state !== 'none' ? <ActivityIcon activity={running} /> : null}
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
