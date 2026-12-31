import { useEffect, useRef, useState, type FormEvent, type JSX, type ReactNode } from 'react'
import { whoApproves } from '../../../shared/approval'
import type { Effort } from '../../../shared/effort'
import { EffortSelect } from '../models/EffortSelect'
import { ModelInput } from '../models/ModelInput'
import {
  DEFAULT_WIKI_FOLDER,
  MAX_ROUNDS_MAX,
  PAIRS_AT_ONCE_MAX,
  type GateSwitches,
  type InvalidRoleFile,
  type MergeMethod,
  type OfferedPack,
  type ProjectSettings,
  type RolePack,
  type RoleRow,
  type SettingsField,
  roleSetting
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
  /** Whether a team's agents may edit only inside its checkout (#300). */
  keepInCheckout: boolean
  reviewAccount: string
  reviewTokenFile: string
  hiddenLabels: string
  maxRounds: string
  roleModels: Record<string, string>
  roleEfforts: Record<string, Effort>
  /** Whether the taskmaster picks the model and effort of roles left at Default (#432). */
  leadChoosesModels: boolean
  /** What is saved per role, with your changes (#195). A role left out has the row's own value. */
  rolesOn: Record<string, boolean>
  /** More skills per role, comma-separated as typed (#196). */
  roleSkills: Record<string, string>
  /** Whether each merge gate is on (#197). */
  gates: GateSwitches
  /** The folder inside each repo where it keeps its wiki (#214). */
  wikiFolder: string
  /** Auto queue (#430), and the labels it leaves alone, comma-separated as typed. */
  autoQueue: boolean
  autoQueueLeaveAlone: string
  /** The role packs the project adds from other projects (#577), with your changes. */
  rolePacks: RolePack[]
}

type Messages = Partial<Record<SettingsField, string>>

/** The merge gates' switches (#197), each with what off means. */
const GATES: readonly { key: keyof GateSwitches; label: string; off: string }[] = [
  {
    key: 'approved',
    label: 'Approved',
    off: 'Off: a pull request can merge without an approval, also while a reviewer still reviews it or has asked for changes.'
  },
  {
    key: 'checks',
    label: 'Checks',
    off: 'Off: checks are not waited for. A conflict still stops the merge.'
  },
  {
    key: 'blockers',
    label: 'Blockers',
    off: 'Off: open "Blocked by" issues do not stop the merge.'
  },
  {
    key: 'mainHealthy',
    label: 'Main healthy',
    off: "Off: the default branch's latest run is not looked at."
  }
]

/** Under the Wiki folder field (#214). */
const WIKI_FOLDER_HELP =
  'Where each repo keeps its wiki. The librarian writes here, and every agent reads it.'

/** Under Keep agents in their checkout (#300). */
const KEEP_IN_CHECKOUT_HELP =
  "A team's agents may edit files only inside the team's checkout. Shell commands are not checked."

/** Under Auto queue (#430). */
const AUTO_QUEUE_HELP =
  'Queues every open issue a team can take, also new ones, each time the issue list is fetched. Off leaves the queue as it is.'

/** Under the taskmaster's choice of models and effort (#432). */
const LEAD_CHOOSES_HELP =
  'Only while the Taskmaster is on. A role with its model or effort set here keeps it.'

/** Under Auto-merge by default when a new team's approval would be your click on Merge (#197). */
const AUTO_MERGE_NOT_OFFERED =
  'Not offered: no role in this project gives approvals, so your click on Merge is the approval. Switch the Approved gate off to let pull requests merge by themselves.'

/**
 * Role files that are not valid roles, under the rows of the Roles part, each
 * with its reason: those in your roles folder (#195), or the project role
 * files in the project's repos (#533). Nothing when there are none.
 */
function InvalidRoles({
  id,
  heading,
  files
}: {
  id: string
  heading: string
  files: readonly InvalidRoleFile[]
}): JSX.Element | null {
  if (files.length === 0) return null
  return (
    <div className="settings-roles-invalid">
      <p id={id}>{heading}</p>
      <ul aria-labelledby={id}>
        {files.map((file) => (
          <li key={file.reason}>{file.reason}</li>
        ))}
      </ul>
    </div>
  )
}

function toForm(settings: ProjectSettings): Form {
  return {
    pairsAtOnce: String(settings.pairsAtOnce),
    autoMerge: settings.autoMerge,
    mergeMethod: settings.mergeMethod,
    firstPairUsesMainCheckout: settings.firstPairUsesMainCheckout,
    keepInCheckout: settings.keepInCheckout,
    reviewAccount: settings.reviewAccount ?? '',
    reviewTokenFile: settings.reviewTokenFile ?? '',
    hiddenLabels: settings.hiddenLabels.join(', '),
    maxRounds: String(settings.maxRounds),
    roleModels: { ...settings.roleModels },
    roleEfforts: { ...settings.roleEfforts },
    leadChoosesModels: settings.leadChoosesModels,
    rolesOn: { ...settings.rolesOn },
    roleSkills: Object.fromEntries(
      Object.entries(settings.roleSkills).map(([role, names]) => [role, names.join(', ')])
    ),
    gates: { ...settings.gates },
    wikiFolder: settings.wikiFolder,
    autoQueue: settings.autoQueue,
    autoQueueLeaveAlone: settings.autoQueueLeaveAlone.join(', '),
    rolePacks: settings.rolePacks.map((pack) => ({ ...pack }))
  }
}

/** A comma-separated field as a list, like Hidden labels. */
function commaList(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * What the form sends. A role whose switch is locked is left out of the
 * switches, since you cannot change it; a switch or more skills saved for a
 * role whose file is gone are sent back as they were.
 */
function toSettings(form: Form, roles: readonly RoleRow[]): ProjectSettings {
  const locked = new Set(roles.filter((role) => role.locked !== null).map((role) => role.name))
  return {
    pairsAtOnce: Number(form.pairsAtOnce),
    autoMerge: form.autoMerge,
    mergeMethod: form.mergeMethod,
    firstPairUsesMainCheckout: form.firstPairUsesMainCheckout,
    keepInCheckout: form.keepInCheckout,
    reviewAccount: form.reviewAccount.trim() || undefined,
    reviewTokenFile: form.reviewTokenFile.trim() || undefined,
    hiddenLabels: commaList(form.hiddenLabels),
    maxRounds: Number(form.maxRounds),
    roleModels: form.roleModels,
    roleEfforts: form.roleEfforts,
    leadChoosesModels: form.leadChoosesModels,
    rolesOn: Object.fromEntries(Object.entries(form.rolesOn).filter(([name]) => !locked.has(name))),
    roleSkills: Object.fromEntries(
      Object.entries(form.roleSkills).map(([role, text]) => [role, commaList(text)])
    ),
    gates: form.gates,
    wikiFolder: form.wikiFolder.trim(),
    autoQueue: form.autoQueue,
    autoQueueLeaveAlone: commaList(form.autoQueueLeaveAlone),
    rolePacks: form.rolePacks
  }
}

/** Whether two role packs are the same (#577): one project's role of one name. */
function samePack(a: RolePack, b: RolePack): boolean {
  return a.project === b.project && a.role === b.role
}

/** A row's key and the start of its ids: a role pack's by its project too, as its name can be taken (#577). */
function rowKey(role: RoleRow): string {
  return role.pack ? `pack-${role.pack.project}-${role.name}` : role.name
}

/** Whether a row's switch shows on: what the main process said, or your change to it. */
function shownOn(role: RoleRow, form: Form): boolean {
  if (role.locked !== null) return role.on
  return roleSetting(form.rolesOn, role.name) ?? role.on
}

/**
 * The selected project's settings (see docs/wiki/project-settings.md). They
 * apply to pairs started afterwards.
 */
export function SettingsDialog({
  projectId,
  projectName,
  onClose
}: SettingsDialogProps): JSX.Element {
  const [form, setForm] = useState<Form | null>(null)
  const [errors, setErrors] = useState<Messages>({})
  /** The role an error belongs to, by field: shown in that role's row (#196). */
  const [errorRoles, setErrorRoles] = useState<Messages>({})
  const [warnings, setWarnings] = useState<Messages>({})
  const [saved, setSaved] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [invalidRoles, setInvalidRoles] = useState<InvalidRoleFile[]>([])
  const [invalidProjectRoles, setInvalidProjectRoles] = useState<InvalidRoleFile[]>([])
  /** The other projects' project roles this project can add as role packs (#577). */
  const [offeredPacks, setOfferedPacks] = useState<OfferedPack[]>([])
  /** Counts each change to the packs, so only the latest one's rows are drawn. */
  const packsAsked = useRef(0)
  const [newTeamApprovers, setNewTeamApprovers] = useState(0)

  useEffect(() => {
    let current = true
    void window.hecaton.request('projects.getSettings', { id: projectId }).then((result) => {
      if (!current) return
      if (result.ok) {
        setForm(toForm(result.value.settings))
        setWarnings(result.value.warnings)
        setRoles(result.value.roles)
        setInvalidRoles(result.value.invalidRoles)
        setInvalidProjectRoles(result.value.invalidProjectRoles)
        setOfferedPacks(result.value.offeredPacks)
        setNewTeamApprovers(result.value.newTeamApprovers)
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
    setErrorRoles(result.value.errorRoles ?? {})
    setWarnings(result.value.warnings)
    setSaved(result.value.saved)
    if (result.value.saved) {
      setForm(toForm(result.value.settings))
      if (Object.keys(result.value.warnings).length === 0) onClose()
    }
  }

  // Add and Remove (#577): the main process works out the rows with the
  // packs as they are in the form. They are saved with Save.
  const changePacks = async (rolePacks: RolePack[]): Promise<void> => {
    update('rolePacks', rolePacks)
    const asked = ++packsAsked.current
    const result = await window.hecaton.request('projects.roleRows', { id: projectId, rolePacks })
    if (asked !== packsAsked.current) return
    if (!result.ok) {
      setFailure(result.error.message)
      return
    }
    setRoles(result.value.roles)
    setOfferedPacks(result.value.offeredPacks)
  }

  const removePack = (pack: RolePack): Promise<void> =>
    changePacks((form?.rolePacks ?? []).filter((kept) => !samePack(kept, pack)))

  const openRolesFolder = async (): Promise<void> => {
    const result = await window.hecaton.request('agents.openRolesFolder')
    setFailure(result.ok ? null : result.error.message)
  }

  // The id ties the message to its field's aria-describedby.
  const errorLine = (name: SettingsField): JSX.Element | null =>
    errors[name] ? (
      <p className="settings-error" id={`setting-${name}-message`} role="alert">
        {errors[name]}
      </p>
    ) : null

  const field = (name: SettingsField, label: string, control: ReactNode): JSX.Element => (
    <div className="settings-field">
      <label htmlFor={`setting-${name}`}>{label}</label>
      {control}
      {errorLine(name) ??
        (warnings[name] ? (
          <p className="settings-warning" id={`setting-${name}-message`}>
            {warnings[name]}
          </p>
        ) : null)}
    </div>
  )

  // Asked with the switch as it is now, saved or not (#197). A saved "on" is
  // kept and not used.
  const autoMergeOffered =
    form === null ||
    whoApproves({ approvedGate: form.gates.approved, approvers: newTeamApprovers }) !== 'you'

  // The more skills error shows in its role's row, or under the rows when no row has it.
  const skillsErrorRole =
    errors.roleSkills !== undefined && roles.some((role) => role.name === errorRoles.roleSkills)
      ? errorRoles.roleSkills
      : undefined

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
              'Teams at once',
              <input
                id="setting-pairsAtOnce"
                type="number"
                min={1}
                max={PAIRS_AT_ONCE_MAX}
                value={form.pairsAtOnce}
                onChange={(event) => update('pairsAtOnce', event.target.value)}
              />
            )}
            {field(
              'autoMerge',
              'Auto-merge by default',
              <>
                <input
                  id="setting-autoMerge"
                  type="checkbox"
                  checked={autoMergeOffered && form.autoMerge}
                  disabled={!autoMergeOffered}
                  aria-describedby={autoMergeOffered ? undefined : 'setting-autoMerge-note'}
                  onChange={(event) => update('autoMerge', event.target.checked)}
                />
                {autoMergeOffered ? null : (
                  <p className="settings-field-note" id="setting-autoMerge-note">
                    {AUTO_MERGE_NOT_OFFERED}
                  </p>
                )}
              </>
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
              'Let the first team use the main checkout',
              <input
                id="setting-firstPairUsesMainCheckout"
                type="checkbox"
                checked={form.firstPairUsesMainCheckout}
                onChange={(event) => update('firstPairUsesMainCheckout', event.target.checked)}
              />
            )}
            {field(
              'keepInCheckout',
              'Keep agents in their checkout',
              <>
                <input
                  id="setting-keepInCheckout"
                  type="checkbox"
                  role="switch"
                  checked={form.keepInCheckout}
                  aria-describedby="setting-keepInCheckout-note"
                  onChange={(event) => update('keepInCheckout', event.target.checked)}
                />
                <p className="settings-field-note" id="setting-keepInCheckout-note">
                  {KEEP_IN_CHECKOUT_HELP}
                </p>
              </>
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
              'autoQueue',
              'Auto queue',
              <>
                <input
                  id="setting-autoQueue"
                  type="checkbox"
                  role="switch"
                  checked={form.autoQueue}
                  aria-describedby="setting-autoQueue-note"
                  onChange={(event) => update('autoQueue', event.target.checked)}
                />
                <p className="settings-field-note" id="setting-autoQueue-note">
                  {AUTO_QUEUE_HELP}
                </p>
              </>
            )}
            {field(
              'autoQueueLeaveAlone',
              'Labels auto queue leaves alone (comma-separated)',
              <input
                id="setting-autoQueueLeaveAlone"
                value={form.autoQueueLeaveAlone}
                onChange={(event) => update('autoQueueLeaveAlone', event.target.value)}
              />
            )}
            {field(
              'maxRounds',
              'Maximum review rounds',
              <input
                id="setting-maxRounds"
                type="number"
                min={1}
                max={MAX_ROUNDS_MAX}
                value={form.maxRounds}
                onChange={(event) => update('maxRounds', event.target.value)}
              />
            )}
            {field(
              'wikiFolder',
              'Wiki folder',
              <>
                <input
                  id="setting-wikiFolder"
                  value={form.wikiFolder}
                  placeholder={DEFAULT_WIKI_FOLDER}
                  aria-invalid={errors.wikiFolder !== undefined}
                  aria-describedby={`setting-wikiFolder-note${errors.wikiFolder !== undefined ? ' setting-wikiFolder-message' : ''}`}
                  onChange={(event) => update('wikiFolder', event.target.value)}
                />
                <p className="settings-field-note" id="setting-wikiFolder-note">
                  {WIKI_FOLDER_HELP}
                </p>
              </>
            )}
            <fieldset className="settings-gates" aria-describedby="settings-gates-note">
              <legend>Merge gates</legend>
              {GATES.map((gate) => {
                const switchId = `setting-gate-${gate.key}`
                return (
                  <div key={gate.key} className="settings-gate">
                    <div className="settings-role-head">
                      {/* A switch: a screen reader says "Checks, on" or "Checks, off". */}
                      <input
                        id={switchId}
                        type="checkbox"
                        role="switch"
                        checked={form.gates[gate.key]}
                        aria-describedby={`${switchId}-off`}
                        onChange={(event) =>
                          update('gates', { ...form.gates, [gate.key]: event.target.checked })
                        }
                      />
                      <label htmlFor={switchId}>{gate.label}</label>
                    </div>
                    <p className="settings-role-description" id={`${switchId}-off`}>
                      {gate.off}
                    </p>
                  </div>
                )
              })}
              <p className="settings-note" id="settings-gates-note">
                Gate switches apply at once, also to teams that are running.
              </p>
            </fieldset>
            <fieldset
              className="settings-roles"
              aria-describedby="setting-rolesOn-message setting-roleModels-message setting-roleEfforts-message setting-roleSkills-message"
            >
              <legend>Roles</legend>
              {field(
                'leadChoosesModels',
                'The taskmaster picks the model and effort of roles left at Default',
                <>
                  <input
                    id="setting-leadChoosesModels"
                    type="checkbox"
                    checked={form.leadChoosesModels}
                    aria-describedby="setting-leadChoosesModels-note"
                    onChange={(event) => update('leadChoosesModels', event.target.checked)}
                  />
                  <p className="settings-field-note" id="setting-leadChoosesModels-note">
                    {LEAD_CHOOSES_HELP}
                  </p>
                </>
              )}
              {roles.map((role) => {
                const { pack, problem } = role
                // A role pack that cannot run keeps its row, with the reason and Remove (#577).
                if (pack !== null && problem !== null) {
                  const id = `setting-${rowKey(role)}`
                  return (
                    <div
                      key={rowKey(role)}
                      className="settings-role"
                      role="group"
                      aria-labelledby={`${id}-label`}
                    >
                      <div className="settings-role-head">
                        <span className="settings-role-title" id={`${id}-label`}>
                          {role.title}
                        </span>
                        <button
                          type="button"
                          className="settings-role-action"
                          aria-label={`Remove ${role.title}`}
                          onClick={() => void removePack(pack)}
                        >
                          Remove
                        </button>
                      </div>
                      <p className="settings-role-problem">{problem}</p>
                    </div>
                  )
                }
                const on = shownOn(role, form)
                const switchId = `setting-on-${role.name}`
                const skillsId = `setting-skills-${role.name}`
                const skillsError = skillsErrorRole === role.name ? errors.roleSkills : undefined
                return (
                  <div
                    key={rowKey(role)}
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
                        {role.from ?? (role.source === 'built-in' ? 'Built-in' : 'Yours')}
                      </span>
                      {pack !== null ? (
                        <button
                          type="button"
                          className="settings-role-action"
                          aria-label={`Remove ${role.title}`}
                          onClick={() => void removePack(pack)}
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <p className="settings-role-description" id={`${switchId}-description`}>
                      {role.description}
                    </p>
                    {role.locked !== null ? (
                      <p className="settings-role-locked" id={`${switchId}-locked`}>
                        {role.locked}
                      </p>
                    ) : null}
                    {/* Why a project role shows its letter and not its own icon (#534). */}
                    {role.iconFallback !== null ? (
                      <p className="settings-role-icon">{role.iconFallback}</p>
                    ) : null}
                    <div className="settings-field">
                      <label htmlFor={`setting-model-${role.name}`}>Model for {role.title}</label>
                      <ModelInput
                        id={`setting-model-${role.name}`}
                        value={roleSetting(form.roleModels, role.name) ?? ''}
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
                        value={roleSetting(form.roleEfforts, role.name) ?? null}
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
                    {/* The role's own skills, then the project's more skills for it (#196). */}
                    <p className="settings-role-skills" id={`${skillsId}-own`}>
                      Skills of the role: {role.skills.length > 0 ? role.skills.join(', ') : 'none'}
                    </p>
                    <div className="settings-field">
                      <label htmlFor={skillsId}>More skills for {role.title}</label>
                      <input
                        id={skillsId}
                        value={roleSetting(form.roleSkills, role.name) ?? ''}
                        placeholder="None, comma-separated"
                        aria-invalid={skillsError !== undefined}
                        aria-describedby={`${skillsId}-own${skillsError !== undefined ? ` ${skillsId}-message` : ''}`}
                        onChange={(event) =>
                          update('roleSkills', {
                            ...form.roleSkills,
                            [role.name]: event.target.value
                          })
                        }
                      />
                      {skillsError !== undefined ? (
                        <p className="settings-error" id={`${skillsId}-message`} role="alert">
                          {skillsError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                )
              })}
              {errorLine('rolesOn')}
              {errorLine('roleModels')}
              {errorLine('roleEfforts')}
              {skillsErrorRole === undefined ? errorLine('roleSkills') : null}
              <InvalidRoles
                id="settings-roles-invalid-title"
                heading="These files in your roles folder are not roles:"
                files={invalidRoles}
              />
              <InvalidRoles
                id="settings-project-roles-invalid-title"
                heading="These files in the project's repos are not roles:"
                files={invalidProjectRoles}
              />
              {/* The other projects' project roles, to add as role packs (#577). */}
              {offeredPacks.length > 0 ? (
                <div className="settings-packs">
                  <p id="settings-packs-title">Roles from other projects:</p>
                  <ul aria-labelledby="settings-packs-title">
                    {offeredPacks.map((offer) => (
                      <li key={`${offer.project}-${offer.role}`} className="settings-pack">
                        <div className="settings-role-head">
                          <span className="settings-role-title">{offer.title}</span>
                          <span className="settings-role-source">{offer.from}</span>
                          <button
                            type="button"
                            className="settings-role-action"
                            aria-label={`Add ${offer.title}`}
                            onClick={() =>
                              void changePacks([
                                ...form.rolePacks,
                                { project: offer.project, role: offer.role }
                              ])
                            }
                          >
                            Add
                          </button>
                        </div>
                        <p className="settings-role-description">{offer.description}</p>
                      </li>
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
            <p className="settings-note">Changes apply to teams started afterwards.</p>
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
