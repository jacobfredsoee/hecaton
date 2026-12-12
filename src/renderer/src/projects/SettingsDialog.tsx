import { useEffect, useState, type FormEvent, type JSX, type ReactNode } from 'react'
import type { Effort } from '../../../shared/effort'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput } from '../models/ModelInput'
import type { MergeMethod, ProjectSettings, SettingsField } from '../../../shared/projects'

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
    roleEfforts: { ...settings.roleEfforts }
  }
}

function toSettings(form: Form): ProjectSettings {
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
    roleEfforts: form.roleEfforts
  }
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
  const [roles, setRoles] = useState<
    { name: string; title: string; model: string | null; effort: Effort | null }[]
  >([])

  useEffect(() => {
    let current = true
    void window.hecaton.request('projects.getSettings', { id: projectId }).then((result) => {
      if (!current) return
      if (result.ok) {
        setForm(toForm(result.value.settings))
        setWarnings(result.value.warnings)
        setRoles(result.value.roles)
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
      settings: toSettings(form)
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
            {roles.length > 0 ? (
              <fieldset
                className="settings-models"
                aria-describedby="setting-roleModels-message setting-roleEfforts-message"
              >
                <legend>Models and effort</legend>
                {roles.map((role) => (
                  <div key={role.name}>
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
                ))}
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
              </fieldset>
            ) : null}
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
