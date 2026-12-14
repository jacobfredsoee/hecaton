import { useEffect, useState, type FormEvent, type JSX, type ReactNode } from 'react'
import type { Effort } from '../../../shared/effort'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput } from '../models/ModelInput'
import type {
  InvalidRoleFile,
  MergeMethod,
  ProjectSettings,
  RoleRow,
  SettingsField
} from '../../../shared/projects'

interface SettingsDialogProps {
  projectId: string
  projectName: string
  onClose(): void
}

interface Form {
  pairsAtOnce: string
  autoMerge: boolean
  mergeMethod: MergeMethod
  firstPairUsesMainCheckout: boolean
  reviewAccount: string
  reviewTokenFile: string
  hiddenLabels: string
  maxRounds: string
  roleModels: Record<string, string>
  roleEfforts: Record<string, Effort>
  /** What is saved per role, with your changes (#195). A role left out has the row's own value. */
  rolesOn: Record<string, boolean>
}

type Messages = Partial<Record<SettingsField, string>>

function toForm(settings: ProjectSettings): Form {
  return {
    pairsAtOnce: String(settings.pairsAtOnce),
    autoMerge: settings.autoMerge,
    mergeMethod: settings.mergeMethod,
    firstPairUsesMainCheckout: settings.firstPairUsesMainCheckout,
    reviewAccount: settings.reviewAccount ?? '',
    reviewTokenFile: settings.reviewTokenFile ?? '',
    hiddenLabels: settings.hiddenLabels.join(', '),
    maxRounds: String(settings.maxRounds),
    roleModels: { ...settings.roleModels },
    roleEfforts: { ...settings.roleEfforts },
    rolesOn: { ...settings.rolesOn }
  }
}

/**
 * What the form sends. A role whose switch is locked is left out of the
 * switches, since you cannot change it; a switch saved for a role whose file
 * is gone is sent back as it was.
 */
function toSettings(form: Form, roles: readonly RoleRow[]): ProjectSettings {
  const locked = new Set(roles.filter((role) => role.locked !== null).map((role) => role.name))
  return {
    pairsAtOnce: Number(form.pairsAtOnce),
    autoMerge: form.autoMerge,
    mergeMethod: form.mergeMethod,
    firstPairUsesMainCheckout: form.firstPairUsesMainCheckout,
    reviewAccount: form.reviewAccount.trim() || undefined,
    reviewTokenFile: form.reviewTokenFile.trim() || undefined,
    hiddenLabels: form.hiddenLabels
      .split(',')
      .map((label) => label.trim())
      .filter(Boolean),
    maxRounds: Number(form.maxRounds),
    roleModels: form.roleModels,
    roleEfforts: form.roleEfforts,
    rolesOn: Object.fromEntries(Object.entries(form.rolesOn).filter(([name]) => !locked.has(name)))
  }
}

/** Whether a row's switch shows on: what the main process said, or your change to it. */
function shownOn(role: RoleRow, form: Form): boolean {
  if (role.locked !== null || !Object.hasOwn(form.rolesOn, role.name)) return role.on
  return form.rolesOn[role.name] ?? role.on
}

/** The selected project's settings (design section 6). They apply to pairs started afterwards. */
export function SettingsDialog({
  projectId,
  projectName,
  onClose
}: SettingsDialogProps): JSX.Element {
  const [form, setForm] = useState<Form | null>(null)
  const [errors, setErrors] = useState<Messages>({})
  const [warnings, setWarnings] = useState<Messages>({})
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [invalidRoles, setInvalidRoles] = useState<InvalidRoleFile[]>([])

  useEffect(() => {
    let current = true
    void window.hecaton.request('projects.getSettings', { id: projectId }).then((result) => {
      if (!current) return
      if (result.ok) {
        setForm(toForm(result.value.settings))
        setWarnings(result.value.warnings)
        setRoles(result.value.roles)
        setInvalidRoles(result.value.invalidRoles)
      } else {
        setFailure(result.error.message)
      }
    })
    return () => {
      current = false
    }
  }, [projectId])

  const update = <K extends keyof Form>(key: K, value: Form[K]): void => {
    setForm((current) => (current ? { ...current, [key]: value } : current))
    setSaved(false)
  }

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!form) return
    const result = await window.hecaton.request('projects.updateSettings', {
      id: projectId,
      settings: toSettings(form, roles)
    })
    if (!result.ok) {
      setFailure(result.error.message)
      return
    }
    setFailure(null)
    setErrors(result.value.errors)
    setWarnings(result.value.warnings)
    setSaved(result.value.saved)
    if (result.value.saved) {
      setForm(toForm(result.value.settings))
      if (Object.keys(result.value.warnings).length === 0) onClose()
    }
  }

  const openRolesFolder = async (): Promise<void> => {
    const result = await window.hecaton.request('agents.openRolesFolder')
    setFailure(result.ok ? null : result.error.message)
  }

  const field = (name: SettingsField, label: string, control: ReactNode): JSX.Element => (
    <div className="settings-field">
      <label htmlFor={`setting-${name}`}>{label}</label>
      {control}
      {errors[name] ? (
        <p className="settings-error" id={`setting-${name}-message`} role="alert">
          {errors[name]}
        </p>
      ) : warnings[name] ? (
        <p className="settings-warning" id={`setting-${name}-message`}>
          {warnings[name]}
        </p>
      ) : null}
    </div>
  )

  return (
    <div className="dialog-backdrop">
      <div className="dialog settings" role="dialog" aria-label="Project settings">
        <h2 className="dialog-title">Settings for {projectName}</h2>
        {failure ? (
          <p className="settings-error" role="alert">
            {failure}
          </p>
        ) : null}
        {form ? (
          // The app checks the values and says what is wrong next to each field.
          <form noValidate onSubmit={(event) => void save(event)}>
            {field(
              'pairsAtOnce',
              'Pairs at once',
              <input
                id="setting-pairsAtOnce"
                type="number"
                min={1}
                max={8}
                value={form.pairsAtOnce}
                onChange={(event) => update('pairsAtOnce', event.target.value)}
              />
            )}
            {field(
              'autoMerge',
              'Auto-merge by default',
              <input
                id="setting-autoMerge"
                type="checkbox"
                checked={form.autoMerge}
                onChange={(event) => update('autoMerge', event.target.checked)}
              />
            )}
            {field(
              'mergeMethod',
              'Merge method',
              <select
                id="setting-mergeMethod"
                value={form.mergeMethod}
                onChange={(event) => update('mergeMethod', event.target.value as MergeMethod)}
              >
                <option value="squash">Squash</option>
                <option value="merge">Merge commit</option>
                <option value="rebase">Rebase</option>
              </select>
            )}
            {field(
              'firstPairUsesMainCheckout',
              'Let the first pair use the main checkout',
              <input
                id="setting-firstPairUsesMainCheckout"
                type="checkbox"
                checked={form.firstPairUsesMainCheckout}
                onChange={(event) => update('firstPairUsesMainCheckout', event.target.checked)}
              />
            )}
            {field(
              'reviewAccount',
              'Review account (GitHub login)',
              <input
                id="setting-reviewAccount"
                value={form.reviewAccount}
                placeholder="Not set"
                onChange={(event) => update('reviewAccount', event.target.value)}
              />
            )}
            {field(
              'reviewTokenFile',
              'Review token file',
              <input
                id="setting-reviewTokenFile"
                value={form.reviewTokenFile}
                placeholder="/path/to/token, not set"
                onChange={(event) => update('reviewTokenFile', event.target.value)}
              />
            )}
            {field(
              'hiddenLabels',
              'Hidden labels (comma-separated)',
              <input
                id="setting-hiddenLabels"
                value={form.hiddenLabels}
                onChange={(event) => update('hiddenLabels', event.target.value)}
              />
            )}
            {field(
              'maxRounds',
              'Maximum review rounds',
              <input
                id="setting-maxRounds"
                type="number"
                min={1}
                max={10}
                value={form.maxRounds}
                onChange={(event) => update('maxRounds', event.target.value)}
              />
            )}
            <fieldset
              className="settings-roles"
              aria-describedby="setting-rolesOn-message setting-roleModels-message setting-roleEfforts-message"
            >
              <legend>Roles</legend>
              {roles.map((role) => {
                const on = shownOn(role, form)
                const switchId = `setting-on-${role.name}`
                return (
                  <div
                    key={role.name}
                    className="settings-role"
                    role="group"
                    aria-labelledby={`${switchId}-label`}
                  >
                    <div className="settings-role-head">
                      {/* A switch: a screen reader says "Reviewer, on" or "Reviewer, off". */}
                      <input
                        id={switchId}
                        type="checkbox"
                        role="switch"
                        checked={on}
                        disabled={role.locked !== null}
                        aria-describedby={`${switchId}-description${role.locked !== null ? ` ${switchId}-locked` : ''}`}
                        onChange={(event) =>
                          update('rolesOn', { ...form.rolesOn, [role.name]: event.target.checked })
                        }
                      />
                      <label htmlFor={switchId} id={`${switchId}-label`}>
                        {role.title}
                      </label>
                      <span className="settings-role-source">
                        {role.source === 'built-in' ? 'Built-in' : 'Yours'}
                      </span>
                    </div>
                    <p className="settings-role-description" id={`${switchId}-description`}>
                      {role.description}
                    </p>
                    {role.locked !== null ? (
                      <p className="settings-role-locked" id={`${switchId}-locked`}>
                        {role.locked}
                      </p>
                    ) : null}
                    <div className="settings-field">
                      <label htmlFor={`setting-model-${role.name}`}>Model for {role.title}</label>
                      <ModelInput
                        id={`setting-model-${role.name}`}
                        value={form.roleModels[role.name] ?? ''}
                        placeholder={role.model ? `Role file: ${role.model}` : 'Default'}
                        onChange={(value) =>
                          update('roleModels', { ...form.roleModels, [role.name]: value })
                        }
                      />
                    </div>
                    <div className="settings-field">
                      <label htmlFor={`setting-effort-${role.name}`}>Effort for {role.title}</label>
                      <EffortSelect
                        id={`setting-effort-${role.name}`}
                        value={form.roleEfforts[role.name] ?? null}
                        defaultLabel={role.effort ? `Role file: ${role.effort}` : 'Default'}
                        onChange={(effort) => {
                          // Default leaves the role out.
                          const others = Object.fromEntries(
                            Object.entries(form.roleEfforts).filter(([name]) => name !== role.name)
                          )
                          update(
                            'roleEfforts',
                            effort ? { ...others, [role.name]: effort } : others
                          )
                        }}
                      />
                    </div>
                  </div>
                )
              })}
              {errors.rolesOn ? (
                <p className="settings-error" id="setting-rolesOn-message" role="alert">
                  {errors.rolesOn}
                </p>
              ) : null}
              {errors.roleModels ? (
                <p className="settings-error" id="setting-roleModels-message" role="alert">
                  {errors.roleModels}
                </p>
              ) : null}
              {errors.roleEfforts ? (
                <p className="settings-error" id="setting-roleEfforts-message" role="alert">
                  {errors.roleEfforts}
                </p>
              ) : null}
              {invalidRoles.length > 0 ? (
                <div className="settings-roles-invalid">
                  <p id="settings-roles-invalid-title">
                    These files in your roles folder are not roles:
                  </p>
                  <ul aria-labelledby="settings-roles-invalid-title">
                    {invalidRoles.map((file) => (
                      <li key={file.file}>{file.reason}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="settings-roles-actions">
                <button type="button" onClick={() => void openRolesFolder()}>
                  Open roles folder
                </button>
              </div>
            </fieldset>
            <p className="settings-note">Changes apply to pairs started afterwards.</p>
            {saved ? <p className="settings-note">Saved.</p> : null}
            <div className="dialog-actions">
              <button type="submit">Save</button>
              <button type="button" onClick={onClose}>
                Close
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  )
}
